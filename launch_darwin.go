package main

import (
	"fmt"
	"os"
	"os/exec"
)

func launch(url string) error {
	fmt.Println(url)
	if os.Getenv("AN_GIOI_NO_BROWSER") == "1" {
		return nil
	}
	if exec.Command("/usr/bin/open", "-a", "Google Chrome", url).Run() == nil {
		return nil
	}
	return exec.Command("/usr/bin/open", url).Run()
}

func main() {
	if err := run(launch); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
}
