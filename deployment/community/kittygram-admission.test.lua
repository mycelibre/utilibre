-- SPDX-FileCopyrightText: 2026 Mycelibre contributors
-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Isolated image only. No sockets, saved accounts or real metadata.
local root = assert(arg[1])
local json = require("cjson")
local m = package.loaded
local total = 0
local function check(name, run)
    run()
    total = total + 1
    print(json.encode({test=name, passed=true}))
end
local pause, counts, attempts, suppressed = 45, 0, 0, 0
local state = {}
function state:incr()
    counts = counts + 1
    return counts
end
function state:replace() error("local suppression started an upstream cooldown") end
function state:ttl() return 600 end
ngx = {null=json.null, shared={web_state=state}, re={match=function() return true end}}
m["lapis.config"] = {get=function() return {
    proxies={}, ratelimits={window_length=660, request_limit=200, cooldown_on_ratelimit=true}
} end}
m["lib.helpers"] = {create_error=setmetatable({}, {__index=function(_, kind)
    return function() return {has_errors=true, error_type=kind} end
end})}
m["ngx.resp"], m["htmlparser"], m["lib.instagram.web.html_util"] = {}, {}, {}
m["lapis.util"] = {encode_query_string=function() return "" end}
m["lapis.util.encoding"] = {decode_base64=function(s) return s end}
m["lib.upstream_guard"] = {remaining=function() return pause end}
m["lib.delivery_metrics"] = {record=function(key)
    assert(key == "metadata_suppressed_cooldown")
    suppressed = suppressed + 1
end}
m["lib.http"] = function()
    attempts = attempts + 1
    return {utilibre_suppressed="cooldown", headers={["retry-after"]="17"}, status=429}
end
local function load_web(name) return dofile(root .. "/lib/instagram/web/" .. name .. ".lua") end
local html, api = load_web("html"), load_web("api")
table.unpack = table.unpack or unpack
local function requests()
    return html.request("fixture", "/fixture"), api.request(api.endpoints.user_posts,
        {path={"fixture"}, query={}}, "user_posts")
end
check("shared pause preserves both local budgets",function()
    local h,a = requests()
    assert(h.retry_after == 45 and a.retry_after == 45)
    assert(counts == 0 and attempts == 0 and suppressed == 2)
end)
check("admission race returns the shared wait without another pause",function()
    pause = 0
    local h,a = requests()
    assert(h.retry_after == 17 and a.retry_after == 17 and attempts == 2)
end)

local entries, writes = {}, 0
m["models.users"] = {get_user=function() end, save_user=function() error("unexpected write") end}
m["lib.cache"] = {
    query_item=function(key) return entries[key] or ngx.null end,
    cache_item=function() writes = writes + 1 end,
}
m["lib.instagram.web.graphql"] = {}
m["lib.formatters"] = {}
m["lib.instagram.web.html"], m["lib.instagram.web.api"] = html, api
local timeline, grid = load_web("user/timeline"), load_web("user/grid")
m["lib.instagram.web.user.timeline"], m["lib.instagram.web.user.grid"] = timeline, grid
m["lib.instagram.web.user.info"] = function() error("unexpected profile lookup") end
local profile = load_web("user")
check("paginated profile hits never renew either lifetime",function()
    local user = {id="12", username="example"}
    entries["ig:user:example"] = user
    entries["ig:grid:all:example:next"] = {items={}}
    local result = profile("example", json.encode({cursor="next", id="12", kind="grid"}), "all", "grid")
    assert(result.info == user and result.grid.items and writes == 0 and attempts == 2)
end)
check("cached timeline still supplies its author without a write",function()
    entries["ig:timeline:example:latest"] = {items={{user=entries["ig:user:example"]}}}
    local result, id = timeline.get_timeline("example")
    assert(id == "12" and result.items[1].user.username == "example" and writes == 0)
end)
check("invalid cursors are rejected before any lookup",function()
    for _, cursor in ipairs({"broken", "null", "[]", '{"cursor":"latest"}', '{"cursor":true}'}) do
        assert(profile("example",cursor,"all","grid").error_type=="not_found")
    end
    assert(attempts == 2)
end)
check("a paused reel without a profile ID preserves its retry delay",function()
    pause = 12
    local result = profile("example",nil,"reels","timeline")
    assert(result.error_type == "ratelimited" and result.retry_after == 12 and attempts == 2)
end)
print(json.encode({summary=true, passed=total, failed=0}))
