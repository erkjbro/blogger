package httpapi

import (
	"bufio"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"
)

// TestOpenAPIMatchesRoutes fails when a route is added to the server but not
// documented in openapi.yaml, or documented but not served. The frontend's
// generated types come from the spec, so the two must agree.
func TestOpenAPIMatchesRoutes(t *testing.T) {
	f, err := os.Open("../../openapi.yaml")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()

	pathLine := regexp.MustCompile(`^  (/\S+):\s*$`)
	methodLine := regexp.MustCompile(`^    (get|put|post|patch|delete):\s*$`)

	var spec []string
	var current string
	inPaths := false
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := sc.Text()
		switch {
		case line == "paths:":
			inPaths = true
		case inPaths && len(line) > 0 && line[0] != ' ' && line[0] != '#':
			inPaths = false
		case !inPaths:
		case pathLine.MatchString(line):
			current = pathLine.FindStringSubmatch(line)[1]
		case methodLine.MatchString(line):
			spec = append(spec, strings.ToUpper(methodLine.FindStringSubmatch(line)[1])+" "+current)
		}
	}
	if err := sc.Err(); err != nil {
		t.Fatal(err)
	}

	var served []string
	for _, rt := range NewServer(Deps{}).routes() {
		served = append(served, rt.pattern)
	}

	slices.Sort(spec)
	slices.Sort(served)
	for _, p := range served {
		if !slices.Contains(spec, p) {
			t.Errorf("served but not in openapi.yaml: %s", p)
		}
	}
	for _, p := range spec {
		if !slices.Contains(served, p) {
			t.Errorf("in openapi.yaml but not served: %s", p)
		}
	}
	if len(spec) == 0 {
		t.Fatal("parsed no operations from openapi.yaml")
	}
}
