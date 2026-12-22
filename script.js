document.addEventListener("DOMContentLoaded", () => {
  const $ = selector => document.querySelector(selector);
  const tabs = document.querySelectorAll(".tab");
  const links = $("#nav-links");
  const toggle = $("#menu-toggle");

  // 1. Intro séquentielle (2s par phrase) + Click anywhere to Skip
  const introEl = $("#intro");
  const introWordEl = $("#intro-word");
  const introWords = ["THE ONE", "THE ONLY", "THE REAL", "STORMY"];
  let wordIdx = 0;
  let introTimer = null;

  function endIntro() {
    if (!introEl) return;
    clearTimeout(introTimer);
    introEl.style.transition = "opacity 0.3s ease";
    introEl.style.opacity = "0";
    setTimeout(() => introEl.remove(), 300);
  }

  if (introEl) {
    introEl.addEventListener("click", endIntro);
  }

  function runIntro() {
    if (!introEl || !document.body.contains(introEl)) return;
    if (wordIdx < introWords.length) {
      if (introWordEl) introWordEl.textContent = introWords[wordIdx];
      if (wordIdx === introWords.length - 1 && introWordEl) {
        introWordEl.style.transition = "transform 2s ease, opacity 0.6s ease 1.4s";
        introWordEl.style.transform = "scale(1.5)";
        introWordEl.style.opacity = "0";
      }
      wordIdx++;
      introTimer = setTimeout(runIntro, 2000);
    } else {
      endIntro();
    }
  }
  runIntro();

  // 2. Smart Darija / Arabizi Normalizer
  function normalizeDarija(str) {
    if (!str) return "";
    return str
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/3/g, "a")
      .replace(/2/g, "a")
      .replace(/7/g, "h")
      .replace(/9/g, "k")
      .replace(/q/g, "k")
      .replace(/kh/g, "k")
      .replace(/5/g, "k")
      .replace(/gh/g, "g")
      .replace(/8/g, "g")
      .replace(/ch/g, "s")
      .replace(/sh/g, "s")
      .replace(/ou/g, "u")
      .replace(/oo/g, "u")
      .replace(/ee/g, "i")
      .replace(/iy/g, "i")
      .replace(/ay/g, "i")
      .replace(/ey/g, "i")
      .replace(/[^a-z0-9\u0600-\u06FF\s]/g, " ")
      .replace(/(.)\1+/g, "$1")
      .replace(/\s+/g, " ")
      .trim();
  }

  function fuzzyWordMatch(word, targetWords) {
    if (word.length < 4) return targetWords.some(w => w.includes(word));
    return targetWords.some(w => {
      if (w.includes(word)) return true;
      if (Math.abs(w.length - word.length) > 1) return false;
      let diffs = 0;
      for (let i = 0, j = 0; i < w.length && j < word.length; i++, j++) {
        if (w[i] !== word[j]) {
          diffs++;
          if (diffs > 1) return false;
          if (w.length > word.length) j--;
          else if (word.length > w.length) i--;
        }
      }
      return true;
    });
  }

  let allTracks = [];

  function getSpotifyEmbed(raw) {
    if (!raw) return "";
    const cleaned = raw.trim().replace(/tembed\/rack/gi, "embed/track");
    const match = cleaned.match(/spotify\.com\/(?:embed\/)?(track|album|playlist|episode)\/([a-zA-Z0-9]{22})/i);
    return match ? "https://spotify.com" + match[1].toLowerCase() + "/" + match[2] + "?utm_source=generator&theme=0" : "";
  }

  function render(query = "") {
    const normQuery = normalizeDarija(query);
    let found = allTracks;

    if (normQuery) {
      const queryWords = normQuery.split(" ").filter(Boolean);
      found = allTracks.filter(t => {
        if (t.searchIndex.includes(normQuery)) return true;
        return queryWords.every(qw => fuzzyWordMatch(qw, t.searchWords));
      });
    }

    const listEl = $("#tracks");
    listEl.innerHTML = found.map(t => `
      <li class="track-card">
        <div class="track-head">
          <img src="${t.cover || 'images/logo.png'}" alt="${t.title}" class="track-cover" loading="lazy" onerror="this.src='images/logo.png'" />
          <div>
            <span class="track-date">${t.date}</span>
            <h3 class="track-title">${t.title}</h3>
          </div>
        </div>
        ${t.famousLyric ? `<p class="track-lyric">“${t.famousLyric}”</p>` : ""}
        ${t.spotify ? `<iframe style="border-radius:12px;border:none;display:block" src="${t.spotify}" width="100%" height="152" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe>` : ""}
      </li>
    `).join("");

    $("#count").textContent = found.length
      ? `${found.length} track${found.length > 1 ? "s" : ""}`
      : "No track found. Try another word.";
  }

  Papa.parse("tracks.csv", {
    download: true,
    header: true,
    skipEmptyLines: true,
    complete: res => {
      allTracks = res.data
        .filter(r => r.Track_Name && r.Track_Name.trim())
        .map(r => {
          const title = r.Track_Name.trim();
          const famousLyric = (r.Famous_Lyric || "").trim();
          const fullLyrics = r.Full_Lyrics || "";
          const searchIndex = normalizeDarija(`${title} ${famousLyric} ${fullLyrics}`);
          return {
            title,
            famousLyric,
            cover: (r.Cover_Image || "").trim(),
            date: (r.Release_Date || "").trim(),
            spotify: getSpotifyEmbed(r.Spotify_Link || r.Spotify_Embed || ""),
            searchIndex,
            searchWords: searchIndex.split(" ").filter(Boolean)
          };
        });

      const line = allTracks.slice(0, 20).map(t => t.title.toUpperCase()).join(" • ") + " • ";
      if ($("#marquee")) $("#marquee").textContent = line + line;
      render();
    }
  });

  // 3. Navigation & Menu
  function setMenu(open) {
    links.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open);
  }

  function showTab() {
    const wanted = location.hash.slice(1);
    const id = [...tabs].some(t => t.id === wanted) ? wanted : "home";
    tabs.forEach(t => t.hidden = t.id !== id);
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