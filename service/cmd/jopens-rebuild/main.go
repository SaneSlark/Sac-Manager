// Rebuild an isolated review SAC from one or more exported MiniSEED files.
package main

import (
	"encoding/json"
	"flag"
	"log"
	"os"
	"time"

	"sacmanager/internal/jopens"
	"sacmanager/internal/sac"
)

func main() {
	id := flag.String("channel", "", "台网.台站.位置.分量")
	stamp := flag.String("hour", "", "北京时间 YYYY-MM-DD HH:00:00")
	out := flag.String("out", "", "新建的复核文件路径，拒绝覆盖")
	flag.Parse()
	hour, err := time.ParseInLocation(time.DateTime, *stamp, sac.China)
	if err != nil {
		log.Fatal(err)
	}
	if *out == "" {
		log.Fatal("请指定 -out")
	}
	report, err := jopens.Rebuild4000(*id, hour, flag.Args(), *out)
	if err != nil {
		log.Fatal(err)
	}
	if err = json.NewEncoder(os.Stdout).Encode(report); err != nil {
		log.Fatal(err)
	}
}
