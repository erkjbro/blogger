// Command api serves the VOB JSON API.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/erkjbro/verbose-octo-blog/api/internal/auth"
	"github.com/erkjbro/verbose-octo-blog/api/internal/config"
	"github.com/erkjbro/verbose-octo-blog/api/internal/httpapi"
	"github.com/erkjbro/verbose-octo-blog/api/internal/store"
)

func main() {
	healthcheck := flag.Bool("healthcheck", false, "probe the local /api/health endpoint and exit (for container health checks)")
	flag.Parse()

	if *healthcheck {
		os.Exit(probe())
	}

	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	if err := run(log); err != nil {
		log.Error("fatal", "err", err)
		os.Exit(1)
	}
}

func run(log *slog.Logger) error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(ctx, cfg.DatabaseURL)
	if err != nil {
		return fmt.Errorf("create db pool: %w", err)
	}
	defer pool.Close()

	srv := &http.Server{
		Addr: ":" + cfg.Port,
		Handler: httpapi.NewServer(httpapi.Deps{
			DB:    pool,
			Store: store.New(pool),
			Auth:  auth.NewManager(cfg.JWTSecret, cfg.SessionTTL, cfg.CookieSecure),
			Log:   log,
		}).Handler(),
		ReadHeaderTimeout: 5 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		log.Info("listening", "addr", srv.Addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case err := <-errCh:
		return err
	case <-ctx.Done():
	}

	log.Info("shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	return srv.Shutdown(shutdownCtx)
}

// probe lets the distroless image (which has no curl/wget) health-check itself.
func probe() int {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8081"
	}
	client := http.Client{Timeout: 3 * time.Second}
	resp, err := client.Get("http://127.0.0.1:" + port + "/api/health")
	if err != nil {
		return 1
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return 1
	}
	return 0
}
