package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"github.com/Maicololiveras/Craft_Visual_Experience/engine/internal/core"
	"os"
	"strings"
)

func main() {
	if e := run(); e != nil {
		fmt.Fprintln(os.Stderr, e)
		os.Exit(1)
	}
}
func emit(v any) error { return json.NewEncoder(os.Stdout).Encode(v) }
func run() error {
	args := os.Args[1:]
	if len(args) == 0 || strings.HasPrefix(args[0], "chrome-extension://") {
		root, e := core.NativeProject()
		if e != nil {
			return e
		}
		return core.Serve(root, os.Stdin, os.Stdout)
	}
	flags := flag.NewFlagSet(args[0], flag.ContinueOnError)
	root := flags.String("project", ".", "Project root")
	spec := flags.String("spec", "", "Compact JSON input specification")
	baseURL := flags.String("base-url", "", "HTTP origin serving the project")
	artifact := flags.String("artifact", "", "Saved artifact ID")
	format := flags.String("format", "html", "Export format")
	revision := flags.String("revision", "", "Expected revision")
	stack := flags.String("stack", "", "Implementation stack")
	event := flags.String("event", "", "Workflow event")
	approved := flags.String("approved", "", "Approved reference image")
	actual := flags.String("actual", "", "Actual runtime image")
	direction := flags.String("direction", "", "Direction ID")
	view := flags.String("view", "", "View ID")
	text := flags.String("text", "", "Finding text")
	evidence := flags.String("evidence", "", "Project-relative evidence path")
	allowed := flags.String("allow", "", "Comma-separated exact source paths authorized for change")
	if e := flags.Parse(args[1:]); e != nil {
		return e
	}
	switch args[0] {
	case "image":
		v, e := core.GenerateImage(*root, *spec)
		if e != nil {
			return e
		}
		return emit(v)
	case "image-status":
		return emit(core.ImageStatus())
	case "edit":
		v, e := core.EditDesign(*root, *spec, *baseURL)
		if e != nil {
			return e
		}
		return emit(v)
	case "artifacts":
		v, e := core.ListArtifacts(*root)
		if e != nil {
			return e
		}
		return emit(v)
	case "artifact":
		v, e := core.GetArtifact(*root, *artifact)
		if e != nil {
			return e
		}
		return emit(v)
	case "restore":
		v, e := core.RestoreArtifact(*root, *artifact, *revision, *baseURL)
		if e != nil {
			return e
		}
		return emit(v)
	case "export":
		v, e := core.ExportArtifact(*root, *artifact, *format)
		if e != nil {
			return e
		}
		return emit(v)
	case "reference":
		v, e := core.AddReference(*root, *spec)
		if e != nil {
			return e
		}
		return emit(v)
	case "references":
		v, e := core.ListReferences(*root)
		if e != nil {
			return e
		}
		return emit(v)
	case "shape":
		v, e := core.Shape(*root, *spec, *baseURL)
		if e != nil {
			return e
		}
		return emit(v)
	case "select":
		v, e := core.SelectDirection(*root, *direction)
		if e != nil {
			return e
		}
		return emit(v)
	case "screens":
		v, e := core.RenderScreens(*root, *spec, *baseURL)
		if e != nil {
			return e
		}
		return emit(v)
	case "preview-tui":
		return core.RunTUIPreview(*root, os.Stdin, os.Stdout)
	case "implementation":
		v, e := core.GenerateImplementation(*root, *stack)
		if e != nil {
			return e
		}
		return emit(v)
	case "stage":
		v, e := core.MarkStage(*root, *event)
		if e != nil {
			return e
		}
		return emit(v)
	case "workflow":
		v, e := core.LoadWorkflow(*root)
		if e != nil {
			return e
		}
		return emit(v)
	case "compare":
		v, e := core.CompareVisual(*root, *approved, *actual)
		if e != nil {
			return e
		}
		return emit(v)
	case "explore":
		v, e := core.Explore(*root)
		if e != nil {
			return e
		}
		return emit(v)
	case "check-scope":
		v, e := core.CheckScope(*root, strings.Split(*allowed, ","))
		if e != nil {
			return e
		}
		if e = emit(map[string]any{"outsideScope": v}); e != nil {
			return e
		}
		if len(v) > 0 {
			return fmt.Errorf("%d cambios fuera del alcance", len(v))
		}
		return nil
	case "finding":
		v, e := core.AddFinding(*root, *direction, *view, *text, *evidence)
		if e != nil {
			return e
		}
		return emit(v)
	case "findings":
		v, e := core.Findings(*root)
		if e != nil {
			return e
		}
		return emit(v)
	case "native":
		return core.Serve(*root, os.Stdin, os.Stdout)
	default:
		return fmt.Errorf("commands: image, image-status, explore, shape, select, screens, edit, artifacts, artifact, restore, export, reference, references, preview-tui, implementation, workflow, stage, compare, check-scope, finding, findings, native")
	}
}
