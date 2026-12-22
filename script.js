document.addEventListener("DOMContentLoaded", () => {
  const $ = selector => document.querySelector(selector);
  const tabs = document.querySelectorAll(".tab");
  const links = $("#nav-links");
  const toggle = $("#menu-toggle");

  // Helpers: safe HTML & URL sanitization
  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeHttpUrl(raw) {
    const val = String(raw ?? "").trim();
    if (!val) return "";
    try {
      const parsed = new URL(val);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.href;
      }
    } catch {
      // ignore invalid URLs
    }
    return "";
  }

  // Image fallback handler (logo.jpg / logo.png / logo.png.jpg, pic1.jpg / pic1.jpg.jpg, etc.)
  function bindImageFallbacks(img) {
    if (!img || img.dataset.fallbackBound === "1") return;
    img.dataset.fallbackBound = "1";

    const rawList = img.dataset.fallbacks || "";
    const seen = new Set();
    const candidates = rawList
      .split(",")
      .map(s => s.trim())
      .filter(s => {
        if (!s || seen.has(s)) return false;
        seen.add(s);
        return true;
      });

    if (!candidates.length) return;

    const currentSrc = img.getAttribute("src") || "";
    let idx = candidates.indexOf(currentSrc);
    if (idx === -1) {
      candidates.unshift(currentSrc);
      idx = 0;
    }

    const advance = () => {
      idx += 1;
      if (idx < candidates.length) {
        img.src = candidates[idx];
      }
    };

    img.addEventListener("error", advance);
    if (img.complete && img.naturalWidth === 0) {
      advance();
    }
  }

  document.querySelectorAll("img[data-fallbacks]").forEach(bindImageFallbacks);

  // Hero background fallback (hero.jpg -> hero.jpg.jpg -> pic1.jpg -> pic1.jpg.jpg)
  function ensureHeroBackground() {
    const heroCandidates = [
      "images/hero.jpg",
      "images/hero.jpg.jpg",
      "images/pic1.jpg",
      "images/pic1.jpg.jpg"
    ];
    let idx = 0;
    const probe = new Image();
    probe.onload = () => {
      document.documentElement.style.setProperty("--hero-bg", `url("${heroCandidates[idx]}")`);
    };
    probe.onerror = () => {
      idx += 1;
      if (idx < heroCandidates.length) {
        probe.src = heroCandidates[idx];
      }
    };
    probe.src = heroCandidates[0];
  }
  ensureHeroBackground();

  // 1. Intro séquentielle (2s par phrase) + Click anywhere to Skip
  const introEl = $("#intro");
  const introWordEl = $("#intro-word");
  const skipBtn = $("#skip-intro");
  const introWords = ["THE ONE", "THE ONLY", "THE REAL", "STORMY"];
  let wordIdx = 0;
  let introTimer = null;
  let introEnded = false;

  function endIntro() {
    if (!introEl || introEnded) return;
    introEnded = true;
    clearTimeout(introTimer);
    document.body.classList.remove("intro-active");
    introEl.classList.add("is-closing");
    document.removeEventListener("keydown", onIntroKey);
    setTimeout(() => introEl.remove(), 320);
  }

  function onIntroKey(e) {
    if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      endIntro();
    }
  }

  if (introEl) {
    document.body.classList.add("intro-active");
    introEl.addEventListener("click", endIntro);
    if (skipBtn) {
      skipBtn.addEventListener("click", e => {
        e.stopPropagation();
        endIntro();
      });
    }
    document.addEventListener("keydown", onIntroKey);
  }

  function runIntro() {
    if (!introEl || introEnded || !document.body.contains(introEl)) return;
    if (wordIdx < introWords.length) {
      const isFinal = wordIdx === introWords.length - 1;
      if (introWordEl) {
        introWordEl.textContent = introWords[wordIdx];
        introWordEl.classList.toggle("is-final", isFinal);
        // Restart CSS zoom animation cleanly for each phrase
        introWordEl.style.animation = "none";
        void introWordEl.offsetWidth;
        introWordEl.style.animation = "";
      }
      wordIdx += 1;
      introTimer = setTimeout(runIntro, 2000);
    } else {
      endIntro();
    }
  }
  runIntro();

  // 2. Smart Darija / Arabizi & Fuzzy Normalizer
  function normalizeBase(str) {
    if (!str) return "";
    return String(str)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, "")
      .replace(/[^a-z0-9\u0600-\u06FF\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizeDarija(str) {
    if (!str) return "";
    return String(str)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, "")
      .replace(/kh/g, "k")
      .replace(/gh/g, "g")
      .replace(/ch/g, "s")
      .replace(/sh/g, "s")
      .replace(/ou/g, "u")
      .replace(/oo/g, "u")
      .replace(/ee/g, "i")
      .replace(/iy/g, "i")
      .replace(/ay/g, "i")
      .replace(/ey/g, "i")
      .replace(/3/g, "a")
      .replace(/2/g, "a")
      .replace(/7/g, "h")
      .replace(/[9q5]/g, "k")
      .replace(/8/g, "g")
      .replace(/[^a-z0-9\u0600-\u06FF\s]/g, " ")
      .replace(/(.)\1+/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
  }

  function editDistance(a, b, maxAllowed) {
    if (a === b) return 0;
    const lenA = a.length;
    const lenB = b.length;
    if (Math.abs(lenA - lenB) > maxAllowed) return maxAllowed + 1;

    let prev = new Array(lenB + 1);
    let curr = new Array(lenB + 1);
    for (let j = 0; j <= lenB; j += 1) prev[j] = j;

    for (let i = 1; i <= lenA; i += 1) {
      curr[0] = i;
      let rowMin = curr[0];
      for (let j = 1; j <= lenB; j += 1) {
        const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
        const val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        curr[j] = val;
        if (val < rowMin) rowMin = val;
      }
      if (rowMin > maxAllowed) return maxAllowed + 1;
      const tmp = prev;
      prev = curr;
      curr = tmp;
    }
    return prev[lenB];
  }

  function fuzzyWordMatch(word, targetWords) {
    if (targetWords.some(w => w.includes(word))) return true;
    const maxDist = word.length >= 6 ? 2 : word.length >= 3 ? 1 : 0;
    if (maxDist === 0) return false;
    return targetWords.some(w => editDistance(word, w, maxDist) <= maxDist);
  }

  // 3. Spotify Embed Parser (/track/, /album/, /playlist/, /episode/)
  function parseSpotify(raw) {
    if (!raw) return null;
    const cleaned = String(raw).trim().replace(/tembed\/rack/gi, "embed/track");
    const match = cleaned.match(
      /(?:open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(?:embed\/)?|spotify:)(track|album|playlist|episode)[/:]([a-zA-Z0-9]{22})/i
    );
    if (!match) return null;
    const type = match[1].toLowerCase();
    const id = match[2];
    return {
      type,
      id,
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`,
      openUrl: `https://open.spotify.com/${type}/${id}`
    };
  }

  const LOGO_FALLBACKS = ["images/logo.jpg", "images/logo.png", "images/logo.png.jpg"];
  const COVER_PLACEHOLDER =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='70' height='70'%3E%3Crect width='70' height='70' fill='%231c1c1c'/%3E%3C/svg%3E";
  const spotifyOEmbedCache = new Map();

  function fetchSpotifyThumbnail(spotify) {
    if (!spotify || !spotify.type || !spotify.id) return Promise.resolve("");
    const key = `${spotify.type}:${spotify.id}`;
    if (spotifyOEmbedCache.has(key)) {
      return spotifyOEmbedCache.get(key);
    }
    const targetUrl = `https://open.spotify.com/${spotify.type}/${spotify.id}`;
    const oembedUrl = `https://open.spotify.com/oembed?url=${encodeURIComponent(targetUrl)}`;
    const promise = fetch(oembedUrl)
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => safeHttpUrl(data && data.thumbnail_url))
      .catch(() => "");
    spotifyOEmbedCache.set(key, promise);
    return promise;
  }

  function applyTrackCoverFallback(img, track) {
    if (!img || !track || img.dataset.coverBound === "1") return;
    img.dataset.coverBound = "1";

    let logoIdx = 0;
    let triedOEmbed = Boolean(track.oembedFailed || track.resolvedCover);

    const nextLogo = () => {
      if (!img.isConnected) return;
      if (logoIdx < LOGO_FALLBACKS.length) {
        const candidate = LOGO_FALLBACKS[logoIdx];
        logoIdx += 1;
        img.src = candidate;
      }
    };

    const tryOEmbed = () => {
      if (triedOEmbed || !track.spotify) {
        nextLogo();
        return;
      }
      triedOEmbed = true;
      fetchSpotifyThumbnail(track.spotify).then(thumbUrl => {
        if (!img.isConnected) return;
        if (thumbUrl && thumbUrl !== track.cover) {
          track.resolvedCover = thumbUrl;
          img.src = thumbUrl;
        } else {
          track.oembedFailed = true;
          nextLogo();
        }
      });
    };

    img.addEventListener("error", () => {
      if (!triedOEmbed && track.spotify) {
        tryOEmbed();
      } else {
        if (triedOEmbed && track.resolvedCover) {
          track.resolvedCover = "";
          track.oembedFailed = true;
        }
        nextLogo();
      }
    });

    const initialCover = track.resolvedCover || track.cover;
    if (!initialCover) {
      if (track.spotify && !track.oembedFailed) {
        tryOEmbed();
      } else {
        nextLogo();
      }
    } else if (img.complete && img.naturalWidth === 0) {
      if (!triedOEmbed && track.spotify) {
        tryOEmbed();
      } else {
        nextLogo();
      }
    }
  }

  let allTracks = [];

  function render(query = "") {
    const baseQuery = normalizeBase(query);
    const normQuery = normalizeDarija(query);
    let found = allTracks;

    if (baseQuery) {
      const isDigitsOnly = /^\d+$/.test(baseQuery);
      if (isDigitsOnly) {
        const exactMatches = allTracks.filter(t => t.baseIndex.includes(baseQuery));
        found = exactMatches.length
          ? exactMatches
          : allTracks.filter(t => normQuery && t.searchIndex.includes(normQuery));
      } else {
        const queryWords = normQuery.split(" ").filter(Boolean);
        found = allTracks.filter(t => {
          if (t.baseIndex.includes(baseQuery)) return true;
          if (normQuery && t.searchIndex.includes(normQuery)) return true;
          return queryWords.length > 0 && queryWords.every(qw => fuzzyWordMatch(qw, t.searchWords));
        });
      }
    }

    const listEl = $("#tracks");
    if (!listEl) return;

    listEl.innerHTML = found
      .map((t, idx) => {
        const initialCover = t.resolvedCover || t.cover;
        const coverSrc = initialCover || (t.spotify && !t.oembedFailed ? COVER_PLACEHOLDER : LOGO_FALLBACKS[0]);
        const spotifyHtml = t.spotify
          ? `
            <iframe
              title="${escapeHtml(t.title)} Spotify player"
              src="${escapeHtml(t.spotify.embedUrl)}"
              width="100%"
              height="152"
              loading="lazy"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            ></iframe>
            <a class="track-spotify-link" href="${escapeHtml(t.spotify.openUrl)}" target="_blank" rel="noopener noreferrer">Open in Spotify ↗</a>
          `
          : "";

        // Full_Lyrics is intentionally hidden from the card UI (used only for search)
        return `
          <li class="track-card">
            <div class="track-head">
              <img
                src="${escapeHtml(coverSrc)}"
                alt="${escapeHtml(t.title)}"
                class="track-cover"
                loading="lazy"
                referrerpolicy="no-referrer"
                data-track-idx="${idx}"
              />
              <div>
                <span class="track-date">${escapeHtml(t.date || "Release date TBA")}</span>
                <h3 class="track-title">${escapeHtml(t.title)}</h3>
              </div>
            </div>
            ${t.famousLyric ? `<p class="track-lyric">“${escapeHtml(t.famousLyric)}”</p>` : ""}
            ${spotifyHtml}
          </li>
        `;
      })
      .join("");

    listEl.querySelectorAll("img[data-track-idx]").forEach(img => {
      const track = found[Number(img.dataset.trackIdx)];
      applyTrackCoverFallback(img, track);
    });

    const countEl = $("#count");
    if (countEl) {
      countEl.textContent = found.length
        ? `${found.length} track${found.length > 1 ? "s" : ""}`
        : "No track found. Try another word.";
    }
  }

  function detectDelimiter(csvText) {
    const firstLine = csvText.split(/\r?\n/, 1)[0] || "";
    const tabs = (firstLine.match(/\t/g) || []).length;
    const commas = (firstLine.match(/,/g) || []).length;
    const semis = (firstLine.match(/;/g) || []).length;
    if (tabs > commas && tabs >= semis) return "\t";
    if (semis > commas && semis > tabs) return ";";
    return ",";
  }

  async function loadTracks() {
    const countEl = $("#count");
    try {
      if (typeof window.Papa === "undefined") {
        throw new Error("PapaParse failed to load.");
      }

      const response = await fetch("tracks.csv", { cache: "no-cache" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} loading tracks.csv`);
      }

      const csvText = (await response.text()).replace(/^\uFEFF/, "");
      const delimiter = detectDelimiter(csvText);

      const res = window.Papa.parse(csvText, {
        header: true,
        delimiter,
        skipEmptyLines: "greedy",
        transformHeader: h => String(h || "").replace(/^\uFEFF/, "").trim()
      });

      allTracks = res.data
        .filter(r => r && r.Track_Name && r.Track_Name.trim())
        .map(r => {
          const title = r.Track_Name.trim();
          const famousLyric = (r.Famous_Lyric || "").trim();
          const fullLyrics = r.Full_Lyrics || "";
          const combined = `${title} ${famousLyric} ${fullLyrics}`;
          const baseIndex = normalizeBase(combined);
          const searchIndex = normalizeDarija(combined);

          return {
            title,
            famousLyric,
            cover: safeHttpUrl(r.Cover_Image),
            date: (r.Release_Date || "").trim(),
            spotify: parseSpotify(r.Spotify_Link || r.Spotify_Embed || ""),
            baseIndex,
            searchIndex,
            searchWords: Array.from(new Set(searchIndex.split(" ").filter(Boolean)))
          };
        });

      const line = allTracks.slice(0, 20).map(t => t.title.toUpperCase()).join(" • ") + " • ";
      if ($("#marquee")) $("#marquee").textContent = line + line;

      const searchEl = $("#search");
      render(searchEl ? searchEl.value : "");
    } catch (err) {
      console.error("Error loading tracks.csv:", err);
      if (countEl) {
        countEl.textContent = "Unable to load tracks.csv. Please refresh the page.";
      }
    }
  }
  loadTracks();

  // 4. Navigation & Menu
  function setMenu(open) {
    links.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
  }

  function showTab() {
    const wanted = location.hash.slice(1);
    const id = [...tabs].some(t => t.id === wanted) ? wanted : "home";
    tabs.forEach(t => (t.hidden = t.id !== id));
    links.querySelectorAll("a").forEach(a => {
      if (a.hash === "#" + id) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    setMenu(false);
    window.scrollTo(0, 0);
  }

  toggle.addEventListener("click", () => setMenu(!links.classList.contains("open")));
  $("#search").addEventListener("input", e => render(e.target.value));
  window.addEventListener("hashchange", showTab);
  showTab();
});
