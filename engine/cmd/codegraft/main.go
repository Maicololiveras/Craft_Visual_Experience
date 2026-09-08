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
	direction := flags.String("direction", "", "Direction ID")
	view := flags.String("view", "", "View ID")
	text := flags.String("text", "", "Finding text")
	evidence := flags.String("evidence", "", "Project-relative evidence path")
	allowed := flags.String("allow", "", "Comma-separated exact source paths authorized for change")
	if e := flags.Parse(args[1:]); e != nil {
		return e
	}
	switch args[0] {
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
		return fmt.Errorf("commands: explore, check-scope, finding, findings, native")
	}
}
