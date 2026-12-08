import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { devNull } from "node:os";
import { createInterface } from "node:readline";
import { test } from "node:test";

test(
  "Express serves the showcase with its catalogue framing policy and pinned teaser player",
  {
    timeout: 15000,
  },
  async (t) => {
    const root = new URL("../", import.meta.url);
    const server = spawn(process.execPath, ["server.js"], {
      cwd: root,
      env: {
        NODE_ENV: "test",
        PORT: "0",
        ACTOR_SALT: "local-showcase-test",
        REQUIRE_AUTH: "1",
        DOTENV_CONFIG_PATH: devNull,
        CORPUS_DEFER_LOAD: "1",
        LLM_PROVIDER: "openai",
        OPENAI_API_KEY: "local-test",
        OPENAI_BASE_URL: "http://127.0.0.1:1/v1",
      },
      stdio: ["ignore", "pipe", "inherit"],
    });
    t.after(() => server.kill());
    const lines = createInterface({ input: server.stdout });
    let base;
    for await (const line of lines) {
      const ready = line.match(/门户已立 · http:\/\/localhost:(\d+)/);
      if (ready) {
        base = `http://127.0.0.1:${ready[1]}`;
        break;
      }
    }
    assert.ok(base, "server must start");
    assert.equal((await fetch(base + "/api/profile")).status, 401);
    assert.deepEqual(await (await fetch(base + "/health-check")).json(), {
      status: "ok",
    });
    const session = await fetch(base + "/api/auth/session");
    assert.equal(session.headers.get("cache-control"), "no-store");
    assert.deepEqual(await session.json(), {
      authenticated: false,
      user: null,
    });
    for (const path of ["/", "/factsheet.html", "/teasers/about.html"]) {
      const response = await fetch(base + path);
      assert.equal(response.status, 200, path);
      assert.match(response.headers.get("content-type"), /^text\/html/);
      const html = await response.text();
      const file = path === "/" ? "/index.html" : path;
      assert.equal(
        html,
        await readFile(new URL("public" + file, root), "utf8"),
      );
      const policy = response.headers.get("content-security-policy").split(";");
      const ancestors = policy.find((directive) =>
        directive.startsWith("frame-ancestors "),
      );
      if (path === "/") {
        assert.equal(ancestors, "frame-ancestors 'self'");
        assert.equal(response.headers.get("x-frame-options"), "SAMEORIGIN");
      } else {
        assert.equal(ancestors, "frame-ancestors *");
        assert.equal(response.headers.get("x-frame-options"), null);
      }
      const scriptSrc = policy.find((directive) =>
        directive.startsWith("script-src "),
      );
      if (path !== "/") {
        const seconds = [...html.matchAll(/data-dur="([\d.]+)"/g)].map((m) =>
          Number(m[1]),
        );
        if (path.includes("/teasers/"))
          assert.ok(seconds.length >= 10 && seconds.length <= 12);
        assert.equal(
          seconds.reduce((sum, duration) => sum + duration, 0),
          path.includes("/teasers/") ? 120 : 0,
        );
        const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
        assert.equal(scripts.length, 1);
        const digest = createHash("sha256")
          .update(scripts[0][1])
          .digest("base64");
        assert.equal(
          scriptSrc,
          `script-src 'sha256-${digest}'`,
          "pin the exact showcase script",
        );
      } else {
        assert.equal(
          scriptSrc,
          path === "/"
            ? "script-src 'self' https://oauth.skoonline.org"
            : "script-src 'self'",
        );
      }
    }
  },
);
