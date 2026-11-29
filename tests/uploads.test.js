// Presigned Uploads (Cloudflare R2).
//
// Der Testserver läuft mit erfundenen R2-Zugangsdaten. Das genügt, weil die
// Signatur lokal berechnet wird — es geht kein Request zu Cloudflare. Was
// dieser Test NICHT abdeckt, ist der echte Upload gegen R2; der braucht die
// produktiven Zugänge und ist nur auf dem Server prüfbar.
const test = require("node:test");
const assert = require("node:assert/strict");
const { startTestServer } = require("./helpers/server");

const R2_ENV = {
  UPLOAD_SIGNING_SECRET: "test-upload-signing-secret-at-least-32-chars",
  PUBLIC_CDN_URL: "https://cdn.example.test",
};

const JPEG = "image/jpeg";

test("Uploads", async (t) => {
  const server = await startTestServer({ env: R2_ENV });
  t.after(() => server.stop());
  const { call, register } = server;

  await t.test("meldet Upload als verfügbar", async () => {
    const user = await register("upl-cfg");
    const res = await call("GET", "/uploads/config", undefined, user.token);

    assert.equal(res.status, 200);
    assert.equal(res.json.enabled, true);
    assert.ok(res.json.maxBytes > 0);
  });

  await t.test("signiert eine Upload-URL", async () => {
    const user = await register("upl-ok");
    const res = await call(
      "POST",
      "/uploads/presign",
      { kind: "avatar", contentType: JPEG, contentLength: 50_000 },
      user.token
    );

    assert.equal(res.status, 200);
    // Der Worker signiert seine eigene PUT-Route (`/api/uploads/put/<key>`).
    assert.match(res.json.uploadUrl, /\/api\/uploads\/put\/avatar\//);
    assert.match(res.json.publicUrl, /^https:\/\/cdn\.example\.test\/avatar\//);
    // Der Schlüssel trägt die Nutzer-ID, damit Besitz aus dem Pfad folgt.
    assert.ok(res.json.key.startsWith(`avatar/${user.id}/`), res.json.key);
    assert.match(res.json.key, /\/[a-f0-9]{32}\.jpg$/, "Zufälliger, nicht erratbarer Name");
  });

  await t.test("schreibt Typ und Größe in die Signatur", async () => {
    const user = await register("upl-sig");
    const res = await call(
      "POST",
      "/uploads/presign",
      { kind: "proof", contentType: JPEG, contentLength: 123_456 },
      user.token
    );

    assert.equal(res.status, 200);
    const url = new URL(res.json.uploadUrl);

    assert.equal(url.searchParams.get("ct"), JPEG, "Content-Type muss signiert sein");
    assert.equal(url.searchParams.get("len"), "123456", "Content-Length muss signiert sein");
    assert.ok(url.searchParams.get("exp"), "Ablaufzeitpunkt fehlt");
    assert.match(url.searchParams.get("sig") || "", /^[a-f0-9]{64}$/, "HMAC-SHA256-Signatur fehlt");
  });

  await t.test("lässt die URL bald verfallen", async () => {
    const user = await register("upl-ttl");
    const res = await call(
      "POST",
      "/uploads/presign",
      { kind: "avatar", contentType: JPEG, contentLength: 1000 },
      user.token
    );

    const exp = Number(new URL(res.json.uploadUrl).searchParams.get("exp"));
    const ttl = exp - Math.floor(Date.now() / 1000);
    assert.ok(ttl > 0 && ttl <= 900, `Ablauf zu lang: ${ttl}s`);
  });

  await t.test("Signierter PUT-Upload in R2 (HMAC, Ablauf, Typ, Größe, Magic Bytes)", async (t) => {
    // Minimales gültiges JPEG (SOI + APP0 + EOI).
    const validJpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00,
      0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
    ]);

    await t.test("nimmt ein gültiges JPEG an und speichert es in R2", async () => {
      const user = await register("put-ok");
      const presign = await call(
        "POST",
        "/uploads/presign",
        { kind: "proof", contentType: JPEG, contentLength: validJpeg.length },
        user.token
      );
      assert.equal(presign.status, 200);

      const putRes = await fetch(presign.json.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": JPEG },
        body: validJpeg,
      });
      assert.equal(putRes.status, 200, "Gültiger Upload muss klappen");
    });

    await t.test("weist eine gefälschte Signatur mit 403 ab", async () => {
      const user = await register("put-badsig");
      const presign = await call(
        "POST",
        "/uploads/presign",
        { kind: "proof", contentType: JPEG, contentLength: validJpeg.length },
        user.token
      );
      const tampered = new URL(presign.json.uploadUrl);
      tampered.searchParams.set("sig", "0".repeat(64));

      const putRes = await fetch(tampered.toString(), {
        method: "PUT",
        headers: { "Content-Type": JPEG },
        body: validJpeg,
      });
      assert.equal(putRes.status, 403);
    });

    await t.test("weist eine abgelaufene URL mit 403 ab", async () => {
      const user = await register("put-exp");
      const presign = await call(
        "POST",
        "/uploads/presign",
        { kind: "proof", contentType: JPEG, contentLength: validJpeg.length },
        user.token
      );
      const expired = new URL(presign.json.uploadUrl);
      expired.searchParams.set("exp", String(Math.floor(Date.now() / 1000) - 60));

      const putRes = await fetch(expired.toString(), {
        method: "PUT",
        headers: { "Content-Type": JPEG },
        body: validJpeg,
      });
      assert.equal(putRes.status, 403);
    });

    await t.test("weist falschen Content-Type ab (Stored-XSS-Schutz)", async () => {
      const user = await register("put-ct");
      const presign = await call(
        "POST",
        "/uploads/presign",
        { kind: "proof", contentType: JPEG, contentLength: validJpeg.length },
        user.token
      );

      const putRes = await fetch(presign.json.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": "text/html" },
        body: validJpeg,
      });
      assert.equal(putRes.status, 400);
    });

    await t.test("weist abweichende Dateigröße ab", async () => {
      const user = await register("put-len");
      const presign = await call(
        "POST",
        "/uploads/presign",
        { kind: "proof", contentType: JPEG, contentLength: validJpeg.length },
        user.token
      );

      const bigger = Buffer.concat([validJpeg, Buffer.from([0x00, 0x00])]);
      const putRes = await fetch(presign.json.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": JPEG },
        body: bigger,
      });
      assert.equal(putRes.status, 400);
    });

    await t.test("weist falsche Magic Bytes (HTML als JPEG getarnt) ab", async () => {
      const fakeJpeg = Buffer.from("<script>alert(1)</script>");
      const user = await register("put-magic");
      const presign = await call(
        "POST",
        "/uploads/presign",
        { kind: "proof", contentType: JPEG, contentLength: fakeJpeg.length },
        user.token
      );

      const putRes = await fetch(presign.json.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": JPEG },
        body: fakeJpeg,
      });
      assert.equal(putRes.status, 400);
    });
  });

  await t.test("lehnt ungültige Anfragen ab", async () => {
    const user = await register("upl-bad");

    const cases = [
      [{ kind: "beliebig", contentType: JPEG, contentLength: 1000 }, "unbekannter Typ"],
      [{ kind: "avatar", contentType: "application/pdf", contentLength: 1000 }, "kein Bild"],
      [{ kind: "avatar", contentType: "text/html", contentLength: 1000 }, "HTML"],
      [{ kind: "avatar", contentType: JPEG, contentLength: 0 }, "leer"],
      [{ kind: "avatar", contentType: JPEG, contentLength: -5 }, "negativ"],
      [{ kind: "avatar", contentType: JPEG, contentLength: 99_000_000 }, "zu groß"],
      [{ kind: "avatar", contentType: JPEG, contentLength: "viel" }, "keine Zahl"],
      [{ kind: "avatar", contentType: JPEG }, "Größe fehlt"],
    ];

    for (const [body, label] of cases) {
      const res = await call("POST", "/uploads/presign", body, user.token);
      assert.equal(res.status, 400, `${label} hätte abgelehnt werden müssen`);
    }
  });

  await t.test("verlangt ein Token", async () => {
    const res = await call("POST", "/uploads/presign", {
      kind: "avatar",
      contentType: JPEG,
      contentLength: 1000,
    });
    assert.equal(res.status, 401);
  });

  await t.test("nimmt die eigene Speicher-URL als Avatar an", async () => {
    const user = await register("upl-avatar");
    const presign = await call(
      "POST",
      "/uploads/presign",
      { kind: "avatar", contentType: JPEG, contentLength: 5000 },
      user.token
    );

    const res = await call(
      "POST",
      `/users/${user.id}/avatar`,
      { image: presign.json.publicUrl },
      user.token
    );
    assert.equal(res.status, 200);
    assert.equal(res.json.avatarUrl, presign.json.publicUrl);
  });

  await t.test("lehnt fremde und beliebige Bild-URLs ab", async () => {
    const owner = await register("upl-eigner");
    const attacker = await register("upl-fremd");

    const presign = await call(
      "POST",
      "/uploads/presign",
      { kind: "avatar", contentType: JPEG, contentLength: 5000 },
      owner.token
    );

    // Fremde URL aus demselben Speicher: der Pfad trägt eine andere ID.
    const stolen = await call(
      "POST",
      `/users/${attacker.id}/avatar`,
      { image: presign.json.publicUrl },
      attacker.token
    );
    assert.equal(stolen.status, 400, "Ein fremdes Bild darf nicht übernehmbar sein");

    // Beliebige externe URLs — sonst hätte man einen Tracking-Pixel im Feed
    // aller Freunde.
    for (const image of [
      "https://boese-seite.example/tracker.png",
      "https://cdn.example.test/../etc/passwd",
      `https://cdn.example.test/avatar/${attacker.id}/nichtgueltig.jpg`,
      "javascript:alert(1)",
    ]) {
      const res = await call("POST", `/users/${attacker.id}/avatar`, { image }, attacker.token);
      assert.equal(res.status, 400, `"${image.slice(0, 40)}" hätte abgelehnt werden müssen`);
    }
  });

  await t.test("nimmt weiterhin Base64-Bilder an (Bestandsdaten)", async () => {
    const user = await register("upl-base64");
    const gif = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

    const res = await call("POST", `/users/${user.id}/avatar`, { image: gif }, user.token);
    assert.equal(res.status, 200, "Der alte Weg muss weiter funktionieren");
  });

  await t.test("Avatar-Wechsel", async (t) => {
    await t.test("ersetzt eine R2-URL durch die nächste", async () => {
      const user = await register("av-wechsel");

      const first = await call(
        "POST",
        "/uploads/presign",
        { kind: "avatar", contentType: JPEG, contentLength: 3000 },
        user.token
      );
      await call("POST", `/users/${user.id}/avatar`, { image: first.json.publicUrl }, user.token);

      const second = await call(
        "POST",
        "/uploads/presign",
        { kind: "avatar", contentType: JPEG, contentLength: 4000 },
        user.token
      );
      const res = await call(
        "POST",
        `/users/${user.id}/avatar`,
        { image: second.json.publicUrl },
        user.token
      );

      assert.equal(res.status, 200);
      assert.equal(res.json.avatarUrl, second.json.publicUrl);

      const me = await call("GET", "/users/me", undefined, user.token);
      assert.equal(me.json.avatar, second.json.publicUrl);
    });

    await t.test("überlebt das Aufräumen des alten Objekts", async () => {
      // Das Löschen läuft ohne await und gegen einen erfundenen R2-Endpunkt,
      // schlägt hier also fehl. Genau das ist der Test: ein misslungenes
      // Aufräumen darf den Bildwechsel nicht kaputt machen.
      const user = await register("av-cleanup");

      const first = await call(
        "POST",
        "/uploads/presign",
        { kind: "avatar", contentType: JPEG, contentLength: 3000 },
        user.token
      );
      await call("POST", `/users/${user.id}/avatar`, { image: first.json.publicUrl }, user.token);

      const gif = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
      const res = await call("POST", `/users/${user.id}/avatar`, { image: gif }, user.token);

      assert.equal(res.status, 200, "Wechsel von R2 auf Base64 muss klappen");
      assert.equal(res.json.avatarUrl, gif);
    });

    await t.test("löscht nichts, wenn dasselbe Bild erneut gesetzt wird", async () => {
      const user = await register("av-gleich");

      const presign = await call(
        "POST",
        "/uploads/presign",
        { kind: "avatar", contentType: JPEG, contentLength: 3000 },
        user.token
      );
      await call("POST", `/users/${user.id}/avatar`, { image: presign.json.publicUrl }, user.token);

      // Zweimal dasselbe Bild: würde hier gelöscht, zeigte das Profil
      // anschließend auf ein Objekt, das es nicht mehr gibt.
      const res = await call(
        "POST",
        `/users/${user.id}/avatar`,
        { image: presign.json.publicUrl },
        user.token
      );

      assert.equal(res.status, 200);
      const me = await call("GET", "/users/me", undefined, user.token);
      assert.equal(me.json.avatar, presign.json.publicUrl);
    });
  });

  await t.test("Beweisfoto im Feed", async (t) => {
    await t.test("speichert das Bild am Beitrag und spielt es im Feed aus", async () => {
      const author = await register("proof-a");
      const friend = await register("proof-b");
      await call("POST", "/friends/request", { receiver_username: friend.name }, author.token);
      await call("POST", "/friends/accept", { sender_username: author.name }, friend.token);

      const presign = await call(
        "POST",
        "/uploads/presign",
        { kind: "proof", contentType: JPEG, contentLength: 80_000 },
        author.token
      );

      const post = await call(
        "POST",
        "/posts",
        {
          text: "📸 Beweisfoto aus „Wortbombe“",
          contextType: "friends",
          contextId: author.id,
          image: presign.json.publicUrl,
        },
        author.token
      );
      assert.equal(post.status, 201);

      // Der eigentliche Punkt: das Bild muss den ganzen Weg bis in den Feed
      // eines Freundes überleben. Es fiel vorher an zwei Stellen heraus — die
      // posts-Tabelle hatte keine image-Spalte, und /api/feed gab das Feld
      // nicht durch.
      const feed = await call("GET", "/feed", undefined, friend.token);
      const entry = feed.json.find((e) => e.id === post.json.id);

      assert.ok(entry, "Der Beitrag muss im Freundes-Feed auftauchen");
      assert.equal(entry.image, presign.json.publicUrl, "Das Bild muss mitkommen");
    });

    await t.test("lehnt ein fremdes Bild am Beitrag ab", async () => {
      const owner = await register("proof-eigner");
      const attacker = await register("proof-fremd");

      const presign = await call(
        "POST",
        "/uploads/presign",
        { kind: "proof", contentType: JPEG, contentLength: 5000 },
        owner.token
      );

      const res = await call(
        "POST",
        "/posts",
        {
          text: "Nicht mein Bild",
          contextType: "friends",
          contextId: attacker.id,
          image: presign.json.publicUrl,
        },
        attacker.token
      );
      assert.equal(res.status, 400);
    });

    await t.test("lehnt eine beliebige externe Bild-URL ab", async () => {
      const user = await register("proof-extern");

      const res = await call(
        "POST",
        "/posts",
        {
          text: "Tracking-Pixel",
          contextType: "friends",
          contextId: user.id,
          image: "https://boese-seite.example/pixel.png",
        },
        user.token
      );
      assert.equal(res.status, 400);
    });

    await t.test("löscht den eigenen Beitrag", async () => {
      const author = await register("del-autor");
      const friend = await register("del-freund");
      await call("POST", "/friends/request", { receiver_username: friend.name }, author.token);
      await call("POST", "/friends/accept", { sender_username: author.name }, friend.token);

      const presign = await call(
        "POST",
        "/uploads/presign",
        { kind: "proof", contentType: JPEG, contentLength: 9000 },
        author.token
      );
      const post = await call(
        "POST",
        "/posts",
        {
          text: "Doch nicht so witzig",
          contextType: "friends",
          contextId: author.id,
          image: presign.json.publicUrl,
        },
        author.token
      );

      const before = await call("GET", "/feed", undefined, friend.token);
      assert.ok(before.json.some((e) => e.id === post.json.id), "Vorher im Freundes-Feed");

      const res = await call("DELETE", `/posts/${post.json.id}`, undefined, author.token);
      assert.equal(res.status, 200);

      // Der eigentliche Punkt: weg beim Autor UND bei allen, die ihn sahen.
      const afterAuthor = await call("GET", "/posts", undefined, author.token);
      assert.ok(!afterAuthor.json.some((p) => p.id === post.json.id));

      const afterFriend = await call("GET", "/feed", undefined, friend.token);
      assert.ok(!afterFriend.json.some((e) => e.id === post.json.id), "Auch aus fremden Feeds");
    });

    await t.test("lässt fremde Beiträge nicht löschen", async () => {
      const author = await register("del-eigner");
      const other = await register("del-fremd");
      await call("POST", "/friends/request", { receiver_username: other.name }, author.token);
      await call("POST", "/friends/accept", { sender_username: author.name }, other.token);

      const post = await call(
        "POST",
        "/posts",
        { text: "Meiner", contextType: "friends", contextId: author.id },
        author.token
      );

      const res = await call("DELETE", `/posts/${post.json.id}`, undefined, other.token);
      assert.equal(res.status, 403);

      const still = await call("GET", "/posts", undefined, author.token);
      assert.ok(still.json.some((p) => p.id === post.json.id), "Der Beitrag muss bleiben");
    });

    await t.test("meldet 404 für einen unbekannten Beitrag", async () => {
      const user = await register("del-404");
      const res = await call("DELETE", "/posts/post-gibtsnicht", undefined, user.token);
      assert.equal(res.status, 404);
    });

    await t.test("verlangt ein Token", async () => {
      const res = await call("DELETE", "/posts/irgendwas");
      assert.equal(res.status, 401);
    });

    await t.test("löscht den Beitrag auch, wenn das Aufräumen des Bildes scheitert", async () => {
      // Das Löschen im Objektspeicher läuft gegen einen erfundenen Endpunkt
      // und schlägt fehl. Der Beitrag ist zu dem Zeitpunkt schon weg — das
      // darf die Antwort nicht kippen.
      const author = await register("del-cleanup");

      const presign = await call(
        "POST",
        "/uploads/presign",
        { kind: "proof", contentType: JPEG, contentLength: 4000 },
        author.token
      );
      const post = await call(
        "POST",
        "/posts",
        {
          text: "Mit Bild",
          contextType: "friends",
          contextId: author.id,
          image: presign.json.publicUrl,
        },
        author.token
      );

      const res = await call("DELETE", `/posts/${post.json.id}`, undefined, author.token);
      assert.equal(res.status, 200);
    });

    await t.test("eine Meldung überlebt das Löschen des Beitrags", async () => {
      const author = await register("del-gemeldet");
      const reporter = await register("del-melder");
      await call("POST", "/friends/request", { receiver_username: reporter.name }, author.token);
      await call("POST", "/friends/accept", { sender_username: author.name }, reporter.token);

      const post = await call(
        "POST",
        "/posts",
        { text: "Etwas Anstößiges", contextType: "friends", contextId: author.id },
        author.token
      );

      await call(
        "POST",
        "/reports",
        {
          reportedUserId: author.id,
          contentType: "post",
          contentId: post.json.id,
          reason: "unangemessen",
        },
        reporter.token
      );

      await call("DELETE", `/posts/${post.json.id}`, undefined, author.token);

      // Die Meldung speichert einen eigenen Textauszug, gerade damit sie
      // nicht ins Leere läuft, wenn der Autor das Original entfernt.
      assert.ok(
        await server.waitForLog(/Etwas Anstößiges/),
        "Der gesicherte Auszug muss den gelöschten Beitrag überdauern"
      );
    });

    await t.test("Beiträge ohne Bild funktionieren unverändert", async () => {
      const user = await register("proof-ohne");

      const res = await call(
        "POST",
        "/posts",
        { text: "Nur Text", contextType: "friends", contextId: user.id },
        user.token
      );
      assert.equal(res.status, 201);

      const feed = await call("GET", "/feed", undefined, user.token);
      const entry = feed.json.find((e) => e.id === res.json.id);
      assert.equal(entry.image, null);
    });
  });

  await t.test("Kontolöschung entfernt auch hochgeladene R2-Bilder des Nutzers", async () => {
    const validJpeg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00,
      0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
    ]);
    const user = await register("upl-del-acct");

    const presignAvatar = await call(
      "POST",
      "/uploads/presign",
      { kind: "avatar", contentType: JPEG, contentLength: validJpeg.length },
      user.token
    );
    const putAvatar = await fetch(presignAvatar.json.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": JPEG },
      body: validJpeg,
    });
    assert.equal(putAvatar.status, 200);

    const presignProof = await call(
      "POST",
      "/uploads/presign",
      { kind: "proof", contentType: JPEG, contentLength: validJpeg.length },
      user.token
    );
    const putProof = await fetch(presignProof.json.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": JPEG },
      body: validJpeg,
    });
    assert.equal(putProof.status, 200);

    const origin = new URL(presignAvatar.json.uploadUrl).origin;
    const headBefore = await fetch(
      `${origin}/__test__/r2-head?key=${encodeURIComponent(presignAvatar.json.key)}`
    ).then((r) => r.json());
    assert.equal(headBefore.exists, true, "Avatar-Objekt muss vor Löschung in R2 existieren");

    const delRes = await call("DELETE", `/users/${user.id}`, undefined, user.token);
    assert.equal(delRes.status, 200);

    const headAvatarAfter = await fetch(
      `${origin}/__test__/r2-head?key=${encodeURIComponent(presignAvatar.json.key)}`
    ).then((r) => r.json());
    const headProofAfter = await fetch(
      `${origin}/__test__/r2-head?key=${encodeURIComponent(presignProof.json.key)}`
    ).then((r) => r.json());

    assert.equal(headAvatarAfter.exists, false, "Avatar in R2 muss mit dem Konto gelöscht werden");
    assert.equal(headProofAfter.exists, false, "Beweisfoto in R2 muss mit dem Konto gelöscht werden");
  });
});

test("Uploads ohne konfigurierten Speicher", async (t) => {
  // Der Normalfall bei lokaler Entwicklung: kein R2, aber die App darf
  // deswegen nicht kaputt sein.
  const server = await startTestServer();
  t.after(() => server.stop());
  const { call, register } = server;

  await t.test("meldet Upload als nicht verfügbar", async () => {
    const user = await register("noupl-cfg");
    const res = await call("GET", "/uploads/config", undefined, user.token);

    assert.equal(res.status, 200);
    assert.equal(res.json.enabled, false);
  });

  await t.test("antwortet mit 503 statt zu scheitern", async () => {
    const user = await register("noupl");
    const res = await call(
      "POST",
      "/uploads/presign",
      { kind: "avatar", contentType: JPEG, contentLength: 1000 },
      user.token
    );

    assert.equal(res.status, 503);
    assert.ok(res.json.error);
  });

  await t.test("Base64-Avatare funktionieren unverändert", async () => {
    const user = await register("noupl-b64");
    const gif = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

    const res = await call("POST", `/users/${user.id}/avatar`, { image: gif }, user.token);
    assert.equal(res.status, 200);
  });
});
