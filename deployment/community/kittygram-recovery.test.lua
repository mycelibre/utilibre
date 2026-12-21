-- SPDX-FileCopyrightText: 2026 Mycelibre contributors
-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Run with the candidate's LuaJIT and no networking. Use /app for its own sources.
local root = assert(arg[1])
local json = require("cjson")
local function load(name) return dofile(root .. "/lib/" .. name .. ".lua") end
local cases = 0
local function check(name, run)
    run()
    print(json.encode({test=name, passed=true}))
    cases = cases + 1
end
local conf = {
    ratelimits={window_length=660, request_limit=100, cooldown_on_ratelimit=true},
    web_session={cookies=false}, proxies={}, cache=dofile(root .. "/conf/cache.lua"),
}
local function failure(kind)
    return function() return {has_errors=true, error_type=kind} end
end
local packages = package.loaded
local state, events = {}, {}
ngx = {null=json.null, var={}, shared={web_state=state}, log=function() end, time=function() return 100000 end}
packages["lapis.util.encoding"] = {encode_base64=function() return "fixture" end}
packages["lapis.util"] = {}
packages["lapis.config"] = {get=function() return conf end}
packages["ngx.resp"] = {add_header=function() error("unexpected debug header") end}
packages["lib.helpers"] = {
    create_error=setmetatable({}, {__index=function(_, k) return failure(k) end}),
    shortcode_to_id=function() return "1" end, encode_query_string=function() return "" end,
}
packages["lib.delivery_metrics"] = {record=function(key) table.insert(events, key) end}
local sends, writes, increments, pause, reason = 0, 0, 0, 0, nil
function state:incr() increments = increments+1 return 1 end
function state:ttl() return 660 end
function state:set() writes = writes+1 end
packages["resty.http"] = {new=function() return {
    set_timeouts=function() end,
    request_uri=function() sends = sends+1 return {status=429, headers={["retry-after"]="701"}} end,
} end}
packages["lib.upstream_guard"] = {
    protected_url=function() return true end, remaining=function() return pause end,
    before=function() return not reason, 17, reason end, observe=function() end,
}
packages["lib.http"] = load("http")
local graphql = load("instagram/web/graphql")
local function fetch() return graphql.request({}, graphql.doc_ids.media_id_post_info, "posts") end
check("shared pause does not consume document slots", function()
    pause = 42
    for _=1,101 do assert(fetch().retry_after == 42) end
    assert(sends == 0 and increments == 0 and writes == 0 and #events == 101)
    pause = 0
end)
for _, value in ipairs({"budget", "cooldown", "unavailable"}) do
    check("local " .. value .. " never sets a new provider deadline", function()
        reason = value
        local r = fetch()
        assert(r.error_type == (value == "unavailable" and "upstream_unavailable" or "ratelimited"))
        assert(r.retry_after == 17 and sends == 0 and writes == 0)
    end)
end
check("provider retry deadline remains enforced", function()
    reason = nil
    assert(fetch().retry_after == 701 and sends == 1 and writes == 1)
end)
local response, detail
local redis = {
    get=function() return response end,
    eval=function(_, _, _, _, _, _, label) detail = label end,
}
packages["lapis.redis"] = {get_redis=function() return redis end}
packages["models.users"] = {save_user=function() error("optional index offline") end}
packages["lib.formatters"] = {format_post={from_media_id_anon=function(x) return x end},
    format_comments={from_web_graphql=function() return {items={}} end}}
local cache = load("cache")
check("empty or malformed cache responses are misses", function()
    assert(cache.query_item("fixture") == ngx.null)
    response = "{"
    assert(cache.query_item("fixture") == ngx.null)
    response = '{"v":1}'
    assert(cache.query_item("fixture").v == 1)
end)
local metrics = load("delivery_metrics")
check("only fixed failure categories reach Redis", function()
    for kind, field in pairs({ratelimited="limited", network_error="unavailable", private="denied",
        not_found="missing", ["arbitrary name"]="other"}) do
        metrics.record("posts_failed", kind)
        assert(detail == "failure_" .. field)
    end
    metrics.record("posts_fresh", "private")
    assert(detail == "")
end)
local invalidated, saved = 0, 0
local item = {id="123", shortcode="ABC", user={id="42", username="test"}}
packages["lib.cache"] = {
    query_item=function() return ngx.null end,
    cache_item=function() saved = saved+1 error("optional cache write") end,
    bulk_save_users={from_comments=function() end},
    invalidate_post=function() invalidated = invalidated+1 end,
    stale_post=function() error("unsafe stale fallback") end,
}
packages["lib.instagram.web.graphql"] = {
    queries={media_id_post_info=function() return {}, {} end},
    request=function() return {data={xig_polaris_media={
        if_not_gated_logged_out=item, comments_connection={edges={}},
    }}} end,
}
packages["resty.lock"] = {new=function() return {lock=function() return 0 end, unlock=function() end} end}
packages["lib.instagram.web.get_comments"] = function() return {items={}} end
local post = load("instagram/web/get_post")
check("optional cache and profile failures preserve a valid post", function()
    local p, comments = post("ABC")
    assert(p == item and comments.items and saved == 2)
end)
check("mismatched and private results never enter the cache", function()
    assert(post("XYZ").error_type == "null_content")
    item.user.is_private = true
    assert(post("ABC").error_type == "null_content" and invalidated == 2 and saved == 2)
end)
print(json.encode({summary=true, passed=cases, failed=0}))
