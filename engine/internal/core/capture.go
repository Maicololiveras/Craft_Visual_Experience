package core

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"time"
)

type CaptureConfig struct {
	Project string `json:"project"`
	Python  string `json:"python"`
	Adapter string `json:"adapter"`
}

func captureView(root string, s Session, message map[string]any) (map[string]any, error) {
	if stringField(message, "projectId") != s.ProjectID || stringField(message, "revision") != s.Revision {
		return nil, fmt.Errorf("revisión obsoleta")
	}
	direction, viewID := stringField(message, "directionId"), stringField(message, "viewId")
	var target View
	for _, d := range s.Directions {
		if d.ID == direction {
			for _, v := range d.Views {
				if v.ID == viewID {
					target = v
				}
			}
		}
	}
	if target.ID == "" || target.Target == "" {
		return nil, fmt.Errorf("vista nativa sin destino explícito")
	}
	if target.Surface != "windows" && target.Surface != "android" && target.Surface != "ios-simulator" && target.Surface != "tui" {
		return nil, fmt.Errorf("superficie de captura no soportada")
	}
	exe, e := os.Executable()
	if e != nil {
		return nil, e
	}
	b, e := os.ReadFile(filepath.Join(filepath.Dir(exe), "config.json"))
	if e != nil {
		return nil, e
	}
	var config CaptureConfig
	if e = json.Unmarshal(b, &config); e != nil {
		return nil, e
	}
	if !filepath.IsAbs(config.Python) || !filepath.IsAbs(config.Adapter) {
		return nil, fmt.Errorf("registra el adaptador nativo con el instalador")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 25*time.Second)
	defer cancel()
	args := []string{config.Adapter, "capture", "--project", root, "--surface", target.Surface, "--target", target.Target}
	if target.Surface == "windows" {
		args = append(args, "--foreground")
	}
	cmd := exec.CommandContext(ctx, config.Python, args...)
	var errbuf bytes.Buffer
	cmd.Stderr = &errbuf
	b, e = cmd.Output()
	if e != nil {
		return nil, fmt.Errorf("captura: %v %s", e, errbuf.String())
	}
	if len(b) > MaxMessage {
		return nil, fmt.Errorf("respuesta de captura demasiado grande")
	}
	var result map[string]any
	if e = json.Unmarshal(b, &result); e != nil {
		return nil, e
	}
	result["projectId"] = s.ProjectID
	result["revision"] = s.Revision
	result["directionId"] = direction
	result["viewId"] = viewID
	f := Finding{Evidence: stringField(result, "artifact"), EvidenceHash: stringField(result, "sha256")}
	result["preview"] = thumbnail(root, f)
	result["textPreview"] = textPreview(root, f)
	result["ok"] = true
	return result, nil
}
