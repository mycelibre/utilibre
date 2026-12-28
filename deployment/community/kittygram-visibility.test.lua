-- SPDX-FileCopyrightText: 2026 Mycelibre contributors
-- SPDX-License-Identifier: AGPL-3.0-or-later
-- Run with the isolated reader's LuaJIT. Only fictional items are used.
local root = assert(arg[1])
local json = require("cjson")
ngx = {null = json.null}
local purged, passed = {}, 0
package.loaded["lib.helpers"] = {create_error={}}
package.loaded["lapis.util.encoding"] = {}
package.loaded["lib.cache"] = {
    invalidate_post = function(code) purged[code] = (purged[code] or 0) + 1 end,
}
local f = dofile(root .. "/lib/formatters.lua")
local function item(code)
    return {pk="42", id="42", code=code, user={username="fiction", id="3", pk="3"},
        display_uri="fixture", image_versions2=json.null, video_versions=json.null,
        carousel_media=json.null, product_type="feed", taken_at=120}
end

local function formatted(kind, nodes)
    local edges, reels = {}, {}
    for _, node in ipairs(nodes) do
        table.insert(edges, {node=node})
        table.insert(reels, {media=node})
    end
    if kind == "timeline" then
        return f.format_timeline.from_timeline_graphql({
            xdt_api__v1__feed__user_timeline_graphql_connection={edges=edges}
        })
    elseif kind == "reels" then
        return f.format_timeline.from_reel_api({items=reels})
    elseif kind == "grid" then
        return f.format_grid.from_anon_web_graphql({
            xig_user_by_username={polaris_ordered_timeline_connection={edges=edges}}
        })
    end
    return f.format_grid.from_anon_reel_web_graphql({
        xig_user_by_username={polaris_clips_connection={edges=edges}}
    })
end

for _, kind in ipairs({"timeline", "reels", "grid", "reel grid"}) do
    for _, field in ipairs({"post", "author"}) do
        purged = {}
        local public, hidden = item("Visible1"), item("Withheld2")
        if field == "post" then hidden.is_private = true else hidden.user.is_private = true end
        local result = formatted(kind, {hidden, public})
        assert(#result.items == 1 and result.items[1].shortcode == public.code)
        assert(purged[hidden.code] == 1 and not purged[public.code])
        passed = passed + 1
    end
end
print(json.encode({summary=true, passed=passed, failed=0}))
