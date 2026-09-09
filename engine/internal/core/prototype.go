package core

import (
	"embed"
	"encoding/json"
	"strings"
)

// The renderer ships in the Go binary. Agents supply data, not repeated HTML.
//
//go:embed prototype.html scene-client.js
var prototypeAssets embed.FS

func renderPrototype(design DesignSpec, direction DirectionSpec, screen ScreenSpec, screens []ScreenSpec, alternative bool) string {
	if screen.Scene != nil {
		return renderScenePrototype(design, direction, screen, screens, false)
	}
	data, _ := json.Marshal(map[string]any{"design": design, "direction": direction, "screen": screen, "screens": screens, "alternative": alternative, "images": design.artworkData})
	template, _ := prototypeAssets.ReadFile("prototype.html")
	return strings.Replace(string(template), "/*CRAFT_SPEC*/null", string(data), 1)
}

func renderPrototypeBundle(design DesignSpec, direction DirectionSpec, screen ScreenSpec, screens []ScreenSpec) string {
	if screen.Scene != nil {
		return renderScenePrototype(design, direction, screen, screens, true)
	}
	data, _ := json.Marshal(map[string]any{"design": design, "direction": direction, "screen": screen, "screens": screens, "bundle": true, "images": design.artworkData})
	template, _ := prototypeAssets.ReadFile("prototype.html")
	return strings.Replace(string(template), "/*CRAFT_SPEC*/null", string(data), 1)
}
