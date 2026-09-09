package core

import (
	"bytes"
	"encoding/base64"
	"image"
	"image/jpeg"
	_ "image/png"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

func thumbnail(root string, f Finding) string {
	path, e := filepath.EvalSymlinks(filepath.Join(root, f.Evidence))
	if e != nil {
		return ""
	}
	base, _ := filepath.Abs(filepath.Join(root, ".codegraft", "evidence"))
	base, _ = filepath.EvalSymlinks(base)
	path, _ = filepath.Abs(path)
	if !within(base, path) {
		return ""
	}
	b, e := os.ReadFile(path)
	if e != nil || len(b) > 32<<20 || hash(b) != f.EvidenceHash {
		return ""
	}
	cache := filepath.Join(root, ".codegraft", "thumbnails", f.EvidenceHash+".jpg")
	if cached, err := os.ReadFile(cache); err == nil && len(cached) < 60000 {
		return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(cached)
	}
	cfg, _, e := image.DecodeConfig(bytes.NewReader(b))
	if e != nil || cfg.Width <= 0 || cfg.Height <= 0 || int64(cfg.Width)*int64(cfg.Height) > 20000000 {
		return ""
	}
	src, _, e := image.Decode(bytes.NewReader(b))
	if e != nil {
		return ""
	}
	w := 320
	h := cfg.Height * w / cfg.Width
	if h > 240 {
		h = 240
		w = cfg.Width * h / cfg.Height
	}
	if w < 1 || h < 1 {
		return ""
	}
	dst := image.NewRGBA(image.Rect(0, 0, w, h))
	for y := 0; y < h; y++ {
		for x := 0; x < w; x++ {
			dst.Set(x, y, src.At(src.Bounds().Min.X+x*cfg.Width/w, src.Bounds().Min.Y+y*cfg.Height/h))
		}
	}
	var out bytes.Buffer
	if jpeg.Encode(&out, dst, &jpeg.Options{Quality: 65}) != nil || out.Len() > 60000 {
		return ""
	}
	_ = atomicWrite(cache, out.Bytes())
	return "data:image/jpeg;base64," + base64.StdEncoding.EncodeToString(out.Bytes())
}

var terminalEscapes = regexp.MustCompile("\x1b\\[[0-?]*[ -/]*[@-~]|\x1b\\][^\x07]*(?:\x07)")

func textPreview(root string, f Finding) string {
	ext := strings.ToLower(filepath.Ext(f.Evidence))
	if ext != ".ansi" && ext != ".txt" && ext != ".json" {
		return ""
	}
	path, e := filepath.EvalSymlinks(filepath.Join(root, f.Evidence))
	if e != nil {
		return ""
	}
	base, _ := filepath.Abs(filepath.Join(root, ".codegraft", "evidence"))
	base, _ = filepath.EvalSymlinks(base)
	path, _ = filepath.Abs(path)
	if !within(base, path) {
		return ""
	}
	b, e := os.ReadFile(path)
	if e != nil || len(b) > 32<<20 || hash(b) != f.EvidenceHash {
		return ""
	}
	text := terminalEscapes.ReplaceAllString(strings.ToValidUTF8(string(b), "�"), "")
	if len(text) > 24000 {
		text = strings.ToValidUTF8(text[:24000], "") + "\n[Vista previa truncada; leer el original]"
	}
	return text
}
