/* December 2026 catalog refresh. Apply after the historical release overlays. */
(() => {
  const priorText = t, priorTerm = tx, priorMatch = queryMatch, priorLanguage = setLanguage;
  let release, featured = [];
  const locale = () => release.labels[LANG] || release.labels.ru;
  const title = "AI Ecosystem Catalog v15";

  t = key => release && key === "version" ? locale().version
    : release && key === "title" ? title : priorText(key);
  tx = value => release?.terms[LANG]?.[String(value)] ?? priorTerm(value);
  queryMatch = (item, query) => {
    const exact = /^"([^"]+)"$/.exec(query);
    return exact ? String(item.name).toLowerCase() === exact[1].toLowerCase() : priorMatch(item, query);
  };

  function showCard(name) {
    $("#clearNavigator").click();
    if (state.kind !== "Все") { state.kind = "Все"; initFilters(); }
    const input = $("#catalogQ");
    input.value = '"' + name + '"';
    activateTab("catalog");
    renderAll();
    input.focus({preventScroll: true});
    $("#catalog").scrollIntoView({block: "start"});
  }

  function renderRelease() {
    const version = $("#versionText");
    if (version) version.textContent = t("version");
    document.title = title;
    // Keep the historical cards; only the editorial release strip changes.
    for (const id of ["v13Highlights", "v14Highlights"]) {
      const strip = document.getElementById(id);
      if (strip) strip.hidden = true;
    }
    let strip = document.getElementById("v15Highlights");
    if (!strip) {
      strip = document.createElement("section");
      strip.className = "hub releaseHub";
      strip.id = "v15Highlights";
      strip.setAttribute("aria-labelledby", "v15Heading");
      ($("#guides") || $(".navigator")).before(strip);
    }
    const l = locale();
    strip.innerHTML = '<h2 id="v15Heading">' + esc(l.title) + '</h2><p class="muted">' +
      esc(l.intro) + '</p><div class="releaseList">' + featured.map((card, i) =>
        '<button type="button" class="chip" data-feature="' + i + '">' + esc(card.name) +
        '</button>').join("") + '</div>';
    strip.querySelectorAll("[data-feature]").forEach(button => {
      button.onclick = () => showCard(featured[Number(button.dataset.feature)].name);
    });
  }

  function mergeTranslations(item, translations) {
    const merged = {...item.i18n};
    for (const [lang, fields] of Object.entries(translations)) {
      merged[lang] = {...merged[lang], ...fields};
    }
    return merged;
  }

  setLanguage = async (code, options) => {
    await priorLanguage(code, options);
    if (release) renderRelease();
  };

  async function applyRefresh() {
    const [data] = await Promise.all([json("data/v15-extra.json"), release141Ready, catalogReady]);
    const all = new Map([...DATA.models, ...DATA.tools].map(x => [x.name, x]));
    for (const card of data.models) {
      const current = all.get(card.name);
      if (current) Object.assign(current, card, {i18n: mergeTranslations(current, card.i18n)});
      else {
        DATA.models.push(card);
        all.set(card.name, card);
      }
    }
    for (const change of data.updates) {
      const card = all.get(change.name);
      if (!card) throw new Error("Missing update target: " + change.name);
      Object.assign(card, change.patch, change.i18n.ru, {
        i18n: mergeTranslations(card, change.i18n)
      });
    }
    featured = data.highlights.map(name => all.get(name)).filter(Boolean);
    release = data;
    renderRelease();
    initNavigator();
    initFilters();
    renderAll();
  }

  applyRefresh().catch(err => console.error("v15 update failed", err));
})();
