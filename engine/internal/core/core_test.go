package core

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"image"
	"image/color"
	"image/png"
	"os"
	"path/filepath"
	"testing"
)

func put(t *testing.T, path, text string) {
	t.Helper()
	if e := os.MkdirAll(filepath.Dir(path), 0700); e != nil {
		t.Fatal(e)
	}
	if e := os.WriteFile(path, []byte(text), 0600); e != nil {
		t.Fatal(e)
	}
}
func TestExploreIncrementalScopeAndBaseline(t *testing.T) {
	root := t.TempDir()
	put(t, filepath.Join(root, "Main.xaml"), `<Button x:Name="SaveButton" Style="{StaticResource PrimaryButton}"/>`)
	put(t, filepath.Join(root, "secret.ts"), `const password='private'`)
	put(t, filepath.Join(root, "node_modules/a.ts"), `class Dependency{}`)
	inv, e := Explore(root)
	if e != nil || len(inv.Files) != 1 || inv.Files[0].Surface != "desktop-wpf" {
		t.Fatalf("%+v %v", inv, e)
	}
	baseline, e := os.ReadFile(filepath.Join(root, ".codegraft/baseline.json"))
	if e != nil {
		t.Fatal(e)
	}
	inv, e = Explore(root)
	if e != nil || inv.Reused != 1 {
		t.Fatalf("cache: %+v %v", inv, e)
	}
	put(t, filepath.Join(root, "Main.xaml"), `<Button x:Name="SaveButton" Content="Guardar"/>`)
	put(t, filepath.Join(root, "Other.tsx"), `function Other(){}`)
	outside, e := CheckScope(root, []string{"Main.xaml"})
	if e != nil || len(outside) != 1 || outside[0] != "Other.tsx" {
		t.Fatalf("scope: %v %v", outside, e)
	}
	now, _ := os.ReadFile(filepath.Join(root, ".codegraft/baseline.json"))
	if !bytes.Equal(baseline, now) {
		t.Fatal("baseline overwritten")
	}
	os.Remove(filepath.Join(root, "Main.xaml"))
	outside, e = CheckScope(root, []string{"Other.tsx"})
	if e != nil || len(outside) != 1 || outside[0] != "Main.xaml" {
		t.Fatal("deleted file missed", outside, e)
	}
}
func fixture(t *testing.T) string {
	r := t.TempDir()
	put(t, filepath.Join(r, ".craft/session.json"), `{"projectId":"p","revision":"r1","directions":[{"id":"a","views":[{"id":"home","url":"http://localhost/"}]}]}`)
	return r
}
func TestFindingsApprovalAndEvidence(t *testing.T) {
	r := fixture(t)
	put(t, filepath.Join(r, ".codegraft/evidence/a.txt"), "verified capture metadata")
	f, e := AddFinding(r, "a", "home", "Revisar contraste", ".codegraft/evidence/a.txt")
	if e != nil {
		t.Fatal(e)
	}
	if _, e = AddFinding(r, "a", "home", "x", ".craft/session.json"); e == nil {
		t.Fatal("evidence outside directory accepted")
	}
	event := map[string]any{"id": ID(), "projectId": "p", "revision": "r1", "directionId": "a", "kind": "findings.approved", "findingIds": []any{f.ID}, "findingHashes": map[string]any{f.ID: f.ContentHash}}
	msg := map[string]any{"type": "event", "event": event}
	if _, e = Dispatch(r, msg); e != nil {
		t.Fatal(e)
	}
	if _, e = Dispatch(r, msg); e != nil {
		t.Fatal("retry", e)
	}
	paths, _ := filepath.Glob(filepath.Join(r, ".craft/events/*.json"))
	if len(paths) != 1 {
		t.Fatal("duplicate", paths)
	}
	event["revision"] = "r2"
	if _, e = Dispatch(r, msg); e == nil {
		t.Fatal("stale revision accepted")
	}
	event["revision"] = "r1"
	put(t, filepath.Join(r, ".codegraft/evidence/a.txt"), "changed evidence")
	if _, e = Dispatch(r, msg); e == nil {
		t.Fatal("changed evidence accepted")
	}
}
func TestNativeFramingAndInvalidEvents(t *testing.T) {
	r := fixture(t)
	payload := []byte(`{"type":"session"}`)
	var b bytes.Buffer
	binary.Write(&b, binary.NativeEndian, uint32(len(payload)))
	b.Write(payload)
	var out bytes.Buffer
	if e := Serve(r, &b, &out); e != nil {
		t.Fatal(e)
	}
	raw := out.Bytes()
	if int(binary.NativeEndian.Uint32(raw[:4])) != len(raw)-4 {
		t.Fatal("bad framing")
	}
	var result map[string]any
	if e := json.Unmarshal(raw[4:], &result); e != nil || result["ok"] != true {
		t.Fatal(e, result)
	}
	for _, raw := range [][]byte{{1}, {255, 255, 255, 255}, {10, 0, 0, 0, '{', '}'}} {
		if e := Serve(r, bytes.NewReader(raw), &bytes.Buffer{}); e == nil {
			t.Fatal("accepted invalid frame")
		}
	}
	event := map[string]any{"id": ID(), "projectId": "p", "revision": "r1", "directionId": "a", "kind": "implementation.requested", "comments": []any{map[string]any{"text": "pending"}}}
	if _, e := Dispatch(r, map[string]any{"type": "event", "event": event}); e == nil {
		t.Fatal("pending comments accepted")
	}
}
func TestThumbnailBounded(t *testing.T) {
	r := fixture(t)
	p := filepath.Join(r, ".codegraft/evidence/a.png")
	os.MkdirAll(filepath.Dir(p), 0700)
	im := image.NewRGBA(image.Rect(0, 0, 800, 600))
	im.Set(10, 10, color.White)
	out, _ := os.Create(p)
	png.Encode(out, im)
	out.Close()
	f, e := AddFinding(r, "a", "home", "x", ".codegraft/evidence/a.png")
	if e != nil {
		t.Fatal(e)
	}
	preview := thumbnail(r, f)
	if len(preview) == 0 || len(preview) > 81000 {
		t.Fatal("bad thumbnail length", len(preview))
	}
}
func BenchmarkExploreCached(b *testing.B) {
	r := b.TempDir()
	for i := 0; i < 200; i++ {
		os.WriteFile(filepath.Join(r, fmt.Sprintf("View%d.tsx", i)), []byte(`export function Component(){return <button id="save">Save</button>}`), 0600)
	}
	Explore(r)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		if _, e := Explore(r); e != nil {
			b.Fatal(e)
		}
	}
}

func TestApprovalPinsShownFindingAndTerminalPreview(t *testing.T) {
	r := fixture(t)
	put(t, filepath.Join(r, ".codegraft/evidence/t.ansi"), "\x1b[31mButton clipped\x1b[0m")
	f, e := AddFinding(r, "a", "home", "Original finding", ".codegraft/evidence/t.ansi")
	if e != nil {
		t.Fatal(e)
	}
	if preview := textPreview(r, f); preview != "Button clipped" {
		t.Fatalf("terminal preview: %q", preview)
	}
	event := map[string]any{"id": ID(), "projectId": "p", "revision": "r1", "directionId": "a", "kind": "findings.approved", "findingIds": []any{f.ID}, "findingHashes": map[string]any{f.ID: f.ContentHash}}
	msg := map[string]any{"type": "event", "event": event}
	if _, e = Dispatch(r, msg); e != nil {
		t.Fatal(e)
	}
	f.Text = "Changed after approval"
	if e = AtomicJSON(filepath.Join(r, ".codegraft/findings", f.ID+".json"), f); e != nil {
		t.Fatal(e)
	}
	event["id"] = ID()
	if _, e = Dispatch(r, msg); e == nil {
		t.Fatal("stale displayed text approved")
	}
	paths, _ := filepath.Glob(filepath.Join(r, ".craft/events/*.json"))
	b, _ := os.ReadFile(paths[0])
	var saved struct {
		Approved []Finding `json:"approvedFindings"`
	}
	json.Unmarshal(b, &saved)
	if len(saved.Approved) != 1 || saved.Approved[0].Text != "Original finding" {
		t.Fatal("approval did not pin original text")
	}
}
