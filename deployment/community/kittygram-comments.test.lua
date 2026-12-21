-- SPDX-FileCopyrightText: 2026 Mycelibre contributors
-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Run with the image's LuaJIT inside a network-none container.
local root = assert(arg[1])
local json = require("cjson")
ngx = {null=json.null}
local passed,entries,requests,locks,recorded=0,{},0,0,{}
local function check(name, run)
    entries,requests,locks,recorded={},0,0,{}
    run()
    passed=passed+1
    print(json.encode({test=name,passed=true}))
end
local post={id="173", shortcode="ABC", user={id="14", username="fiction"}}
local key="ig:shortcode:ABC"
local modules=package.loaded
modules["lib.cache"]={
    query_item=function(k) return entries[k] or ngx.null end,
    stale_post=function(code) assert(code=="ABC"); return entries.stale end,
}
modules["lapis.config"]={get=function() return {} end}
modules["lib.helpers"]={create_error=setmetatable({}, {__index=function(_,name)
    return function() return {has_errors=true,error_type=name} end
end})}
modules["lib.instagram.web.graphql"]={queries={},request=function() error("unexpected provider call") end}
modules["lib.formatters"]={}
modules["models.users"]={}
modules["lib.delivery_metrics"]={record=function(v) recorded[v]=true end}
modules["resty.lock"]={new=function() locks=locks+1;return nil end}
modules["lib.instagram.web.get_comments"]=function(id,cursor)
    requests=requests+1
    assert(id=="173")
    return {items={},cursor=cursor}
end
local fetch=dofile(root.."/lib/instagram/web/get_post.lua")
check("repeat visits never auto-fetch missing comments",function()
    entries[key]=post
    for _=1,20 do
        local p,c=fetch("ABC",nil,false,0)
        assert(p==post and c.deferred)
    end
    assert(requests==0 and locks==0 and recorded.posts_cached)
end)
check("cached comments remain visible during a pause",function()
    entries[key]=post
    local comments={items={{text="sample"}}}
    entries["ig:comments:173:initial"]=comments
    local p,c=fetch("ABC",nil,false,21)
    assert(p==post and c==comments and requests==0)
end)
check("explicit comment load and pagination still work",function()
    entries[key]=post
    local p,c=fetch("ABC",nil,true,0)
    assert(p==post and c.items and requests==1)
    p,c=fetch("ABC","example",false,0)
    assert(c.cursor=="example" and requests==2)
end)
check("a shared pause preserves an eligible fallback without locking",function()
    entries.stale=post
    local p,c=fetch("ABC",nil,false,42)
    assert(p==post and c.has_errors and recorded.posts_stale and requests==0 and locks==0)
end)
check("a cold miss preserves the exact pause and never locks",function()
    local err=fetch("ABC",nil,false,42)
    assert(err.error_type=="ratelimited" and err.retry_after==42)
    assert(locks==0 and requests==0 and recorded.posts_failed and recorded.metadata_suppressed_cooldown)
end)
check("a private cached record cannot be served during a pause",function()
    entries[key]={id="173",shortcode="ABC",user={is_private=true}}
    assert(fetch("ABC",nil,false,42).has_errors and requests==0)
end)
print(json.encode({summary=true,passed=passed,failed=0}))
