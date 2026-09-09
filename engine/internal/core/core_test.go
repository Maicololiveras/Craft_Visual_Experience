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
	"strings"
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

func TestDeterministicDesignWorkflowAndImplementationContract(t *testing.T) {
	root := t.TempDir()
	design := `{"schema":"craft.design.v1","projectId":"daily-craft","title":"Daily Craft","summary":"Plan and review focused work.","mode":"new","platform":"web","primaryAction":"Start focus","features":["Today","Projects","Review"],"brand":{"accent":"#D96C47","tone":"calm"}}`
	put(t, filepath.Join(root, "design.json"), design)
	w, err := Shape(root, filepath.Join(root, "design.json"), "http://127.0.0.1:4173")
	if err != nil || w.Stage != StageDirectionsReady {
		t.Fatalf("shape: %+v %v", w, err)
	}
	var session map[string]any
	b, _ := os.ReadFile(filepath.Join(root, ".craft", "session.json"))
	if json.Unmarshal(b, &session) != nil || len(session["directions"].([]any)) != 3 {
		t.Fatal("shape did not produce exactly three directions")
	}
	if _, err = SelectDirection(root, "missing"); err == nil {
		t.Fatal("accepted a direction outside the review session")
	}
	if w, err = SelectDirection(root, "focus"); err != nil || w.Stage != StageDirectionSelected {
		t.Fatalf("select: %+v %v", w, err)
	}
	screens := `{"schema":"craft.screens.v1","screens":[{"id":"today","title":"Today","kind":"primary","headline":"Protect your attention","description":"One plan, visible at a glance.","primary":"Start focus","items":["Write proposal","Review notes"],"states":["empty","ready","focused"]},{"id":"projects","title":"Projects","kind":"supporting","headline":"Everything in motion","description":"See active work without losing context.","primary":"Open project","items":["Craft","Launch"],"states":["loading","ready","error"]}]}`
	put(t, filepath.Join(root, "screens.json"), screens)
	if w, err = RenderScreens(root, filepath.Join(root, "screens.json"), "http://127.0.0.1:4173"); err != nil || w.Stage != StageReviewing || w.Revision != 1 {
		t.Fatalf("screens: %+v %v", w, err)
	}
	if err = ApplyReviewEvent(root, "feedback.submitted", "focus", 2); err != nil {
		t.Fatal(err)
	}
	if w, err = RenderScreens(root, filepath.Join(root, "screens.json"), "http://127.0.0.1:4173"); err != nil || w.Revision != 2 {
		t.Fatalf("revision: %+v %v", w, err)
	}
	if err = ApplyReviewEvent(root, "design.approved", "focus", 0); err != nil {
		t.Fatal(err)
	}
	if w, err = GenerateImplementation(root, "react"); err != nil || w.Stage != StageSpecReady {
		t.Fatalf("implementation: %+v %v", w, err)
	}
	contract, err := ReadImplementation(root)
	if err != nil || !bytes.Contains(contract, []byte("Approved visual revision: **r2**")) || !bytes.Contains(contract, []byte("Required research record")) {
		t.Fatal("implementation contract is incomplete", err)
	}
}

func TestTUIIsARealTerminalArtifact(t *testing.T) {
	root := t.TempDir()
	design := `{"projectId":"terminal-craft","title":"Terminal Craft","summary":"Operate projects from a keyboard.","mode":"new","platform":"tui","primaryAction":"Run","features":["Jobs"],"brand":{"accent":"#6DAA7F","tone":"technical"}}`
	put(t, filepath.Join(root, "design.json"), design)
	if _, err := Shape(root, filepath.Join(root, "design.json"), "http://127.0.0.1:4173"); err != nil {
		t.Fatal(err)
	}
	if _, err := SelectDirection(root, "command"); err != nil {
		t.Fatal(err)
	}
	put(t, filepath.Join(root, "screens.json"), `{"screens":[{"id":"jobs","title":"Jobs","kind":"primary","headline":"Running jobs","description":"Inspect and control execution.","primary":"Run job","items":["build","test"],"states":["idle","running","failed"]}]}`)
	if _, err := RenderScreens(root, filepath.Join(root, "screens.json"), "http://127.0.0.1:4173"); err != nil {
		t.Fatal(err)
	}
	b, err := os.ReadFile(filepath.Join(root, ".codegraft", "cards", "screens", "r1", "jobs.ansi"))
	if err != nil || !bytes.Contains(b, []byte("\x1b[2J")) || !bytes.Contains(b, []byte("[Enter] Run job")) {
		t.Fatal("missing deterministic ANSI TUI artifact", err)
	}
	var preview bytes.Buffer
	if err = RunTUIPreview(root, strings.NewReader("q\n"), &preview); err != nil || !strings.Contains(preview.String(), "Running jobs") {
		t.Fatal("executable TUI preview failed", err)
	}
}

func TestVisualComparisonProducesEvidence(t *testing.T) {
	root := t.TempDir()
	approved := image.NewRGBA(image.Rect(0, 0, 4, 4))
	actual := image.NewRGBA(image.Rect(0, 0, 4, 4))
	actual.Set(1, 1, color.White)
	for path, im := range map[string]image.Image{"approved.png": approved, "actual.png": actual} {
		out, err := os.Create(filepath.Join(root, path))
		if err != nil {
			t.Fatal(err)
		}
		if err = png.Encode(out, im); err != nil {
			t.Fatal(err)
		}
		out.Close()
	}
	comparison, err := CompareVisual(root, filepath.Join(root, "approved.png"), filepath.Join(root, "actual.png"))
	if err != nil || comparison.ChangedPixels != 1 || comparison.ChangedPercent != 6.25 {
		t.Fatalf("comparison: %+v %v", comparison, err)
	}
	if _, err = os.Stat(filepath.Join(root, comparison.DiffArtifact)); err != nil {
		t.Fatal("diff evidence missing", err)
	}
}
