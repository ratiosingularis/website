(function () {
  "use strict";

  function fmt(n) {
    return Number(n || 0).toLocaleString("en-US");
  }

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") node.className = attrs[k];
        else node.setAttribute(k, attrs[k]);
      });
    }
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function renderHomeStats(stats) {
    var map = {
      "stat-total": fmt(stats.total_solves),
      "stat-proofs": fmt(stats.proofs),
      "stat-disproofs": fmt(stats.disproofs),
      "stat-points": fmt(stats.total_points),
      "stat-avg": stats.avg_points,
      "stat-max": fmt(stats.max_points),
      "stat-fetched": (stats.source_fetched_at || "").replace("T", " ").replace("Z", " UTC"),
      "stat-lean": stats.lean_version || "v4.33.1"
    };
    Object.keys(map).forEach(function (id) {
      var node = document.getElementById(id);
      if (node && map[id] !== undefined) node.textContent = String(map[id]);
    });

    var famRoot = document.getElementById("chart-families");
    if (famRoot && Array.isArray(stats.families)) {
      famRoot.innerHTML = "";
      var maxF = stats.families.reduce(function (m, f) { return Math.max(m, f.count); }, 1);
      stats.families.forEach(function (f) {
        var row = el("div", { class: "bar-row" });
        row.appendChild(el("div", { class: "bar-label" }, f.name));
        var track = el("div", { class: "bar-track" });
        var pct = Math.max(1.5, (f.count / maxF) * 100);
        track.appendChild(el("div", { class: "bar-fill", style: "width:" + pct.toFixed(1) + "%" }));
        row.appendChild(track);
        row.appendChild(el("div", { class: "bar-val" }, fmt(f.count)));
        famRoot.appendChild(row);
      });
    }

    var modRoot = document.getElementById("chart-models");
    if (modRoot && Array.isArray(stats.models)) {
      modRoot.innerHTML = "";
      var maxM = stats.models.reduce(function (m, x) { return Math.max(m, x.count); }, 1);
      stats.models.slice(0, 7).forEach(function (m, idx) {
        var row = el("div", { class: "bar-row" });
        row.appendChild(el("div", { class: "bar-label", title: m.name }, m.name));
        var track = el("div", { class: "bar-track" });
        var pct = Math.max(1.5, (m.count / maxM) * 100);
        track.appendChild(el("div", {
          class: idx === 0 ? "bar-fill bar-fill-accent" : "bar-fill",
          style: "width:" + pct.toFixed(1) + "%"
        }));
        row.appendChild(track);
        row.appendChild(el("div", { class: "bar-val" }, fmt(m.count)));
        modRoot.appendChild(row);
      });
    }

    var dailyRoot = document.getElementById("chart-daily");
    if (dailyRoot && Array.isArray(stats.daily) && stats.daily.length > 1) {
      var data = stats.daily;
      var w = 680, h = 150, padL = 10, padR = 10, padT = 18, padB = 26;
      var maxD = data.reduce(function (m, d) { return Math.max(m, d.count); }, 1);
      var barW = (w - padL - padR) / data.length;
      var ns = "http://www.w3.org/2000/svg";
      var svg = document.createElementNS(ns, "svg");
      svg.setAttribute("viewBox", "0 0 " + w + " " + h);
      svg.setAttribute("class", "spark-svg");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "Daily merged Lean 4 solutions");

      data.forEach(function (d, i) {
        var bh = Math.max(2, ((d.count / maxD) * (h - padT - padB)));
        var x = padL + i * barW + 2;
        var y = h - padB - bh;
        var rect = document.createElementNS(ns, "rect");
        rect.setAttribute("x", x.toFixed(1));
        rect.setAttribute("y", y.toFixed(1));
        rect.setAttribute("width", Math.max(3, barW - 4).toFixed(1));
        rect.setAttribute("height", bh.toFixed(1));
        rect.setAttribute("fill", i === data.length - 1 ? "#a63a24" : "#2d4250");
        var title = document.createElementNS(ns, "title");
        title.textContent = d.date + ": " + d.count + " solves";
        rect.appendChild(title);
        svg.appendChild(rect);

        if (i === 0 || i === data.length - 1 || i === Math.floor(data.length / 2)) {
          var lbl = document.createElementNS(ns, "text");
          lbl.setAttribute("x", (x + (barW - 4) / 2).toFixed(1));
          lbl.setAttribute("y", (h - 8).toString());
          lbl.setAttribute("text-anchor", i === 0 ? "start" : (i === data.length - 1 ? "end" : "middle"));
          lbl.setAttribute("font-family", "ui-monospace, Menlo, monospace");
          lbl.setAttribute("font-size", "10");
          lbl.setAttribute("fill", "#5a5f68");
          lbl.textContent = d.date.slice(5);
          svg.appendChild(lbl);
        }
      });

      var peakLbl = document.createElementNS(ns, "text");
      peakLbl.setAttribute("x", String(w - padR));
      peakLbl.setAttribute("y", "12");
      peakLbl.setAttribute("text-anchor", "end");
      peakLbl.setAttribute("font-family", "ui-monospace, Menlo, monospace");
      peakLbl.setAttribute("font-size", "10");
      peakLbl.setAttribute("fill", "#5a5f68");
      peakLbl.textContent = "peak day: " + fmt(maxD) + " solves";
      svg.appendChild(peakLbl);

      dailyRoot.innerHTML = "";
      dailyRoot.appendChild(svg);
    }
  }

  function initProofBrowser() {
    var tableBody = document.getElementById("proof-rows");
    if (!tableBody) return;

    var qInput = document.getElementById("filter-q");
    var fSelect = document.getElementById("filter-family");
    var pSelect = document.getElementById("filter-polarity");
    var mSelect = document.getElementById("filter-model");
    var countEl = document.getElementById("filter-count");
    var prevBtn = document.getElementById("page-prev");
    var nextBtn = document.getElementById("page-next");
    var pageInfo = document.getElementById("page-info");

    var rows = [];
    var filtered = [];
    var page = 0;
    var pageSize = 50;

    function populateSelect(select, values) {
      values.forEach(function (v) {
        select.appendChild(el("option", { value: v }, v));
      });
    }

    function render() {
      var total = filtered.length;
      var pages = Math.max(1, Math.ceil(total / pageSize));
      if (page >= pages) page = pages - 1;
      if (page < 0) page = 0;

      var start = page * pageSize;
      var slice = filtered.slice(start, start + pageSize);

      tableBody.innerHTML = "";
      if (!slice.length) {
        var tr = el("tr");
        var td = el("td", { colspan: "6", class: "muted" }, "No matching verified entries.");
        tr.appendChild(td);
        tableBody.appendChild(tr);
      } else {
        slice.forEach(function (r) {
          var tr = el("tr");

          var idTd = el("td", { class: "mono" });
          if (r.u) {
            idTd.appendChild(el("a", { href: r.u, target: "_blank", rel: "noopener noreferrer" }, r.id));
          } else {
            idTd.textContent = r.id;
          }
          tr.appendChild(idTd);

          tr.appendChild(el("td", null, r.t));
          tr.appendChild(el("td", { class: "mono" }, r.f));

          var polTd = el("td");
          polTd.appendChild(el("span", {
            class: r.p === "d" ? "tag tag-disproof" : "tag tag-proof"
          }, r.p === "d" ? "disproof" : "proof"));
          tr.appendChild(polTd);

          tr.appendChild(el("td", { class: "mono" }, r.m || "tree / main"));
          tr.appendChild(el("td", { class: "num" }, r.pts > 0 ? String(r.pts) : "—"));
          tableBody.appendChild(tr);
        });
      }

      countEl.textContent = fmt(total) + " matching entries (of " + fmt(rows.length) + " archived)";
      pageInfo.textContent = "Page " + (page + 1) + " / " + pages;
      prevBtn.disabled = page === 0;
      nextBtn.disabled = page >= pages - 1;
    }

    function applyFilters() {
      var q = (qInput.value || "").trim().toLowerCase();
      var fam = fSelect.value;
      var pol = pSelect.value;
      var mod = mSelect.value;

      filtered = rows.filter(function (r) {
        if (fam && r.f !== fam) return false;
        if (pol && r.p !== pol) return false;
        if (mod) {
          if (mod === "__unlabeled__") {
            if (r.m) return false;
          } else if (r.m !== mod) {
            return false;
          }
        }
        if (q) {
          var hay = (r.id + " " + r.t + " " + r.f + " " + r.m + " " + r.d).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });
      page = 0;
      render();
    }

    fetch("data/proofs.json")
      .then(function (r) { return r.json(); })
      .then(function (data) {
        rows = data;
        var fams = Array.from(new Set(rows.map(function (r) { return r.f; }))).sort();
        var mods = Array.from(new Set(rows.map(function (r) { return r.m; }).filter(Boolean))).sort();
        populateSelect(fSelect, fams);
        populateSelect(mSelect, mods);
        mSelect.appendChild(el("option", { value: "__unlabeled__" }, "tree / main (unlabeled)"));

        var params = new URLSearchParams(window.location.search);
        if (params.get("q")) qInput.value = params.get("q");
        if (params.get("family")) fSelect.value = params.get("family");
        if (params.get("polarity")) pSelect.value = params.get("polarity");

        applyFilters();
      })
      .catch(function () {
        tableBody.innerHTML = '<tr><td colspan="6">Unable to load data/proofs.json.</td></tr>';
      });

    qInput.addEventListener("input", applyFilters);
    fSelect.addEventListener("change", applyFilters);
    pSelect.addEventListener("change", applyFilters);
    mSelect.addEventListener("change", applyFilters);
    prevBtn.addEventListener("click", function () { page--; render(); window.scrollTo(0, 0); });
    nextBtn.addEventListener("click", function () { page++; render(); window.scrollTo(0, 0); });
  }

  document.addEventListener("DOMContentLoaded", function () {
    fetch("data/stats.json")
      .then(function (r) { return r.json(); })
      .then(renderHomeStats)
      .catch(function () {});
    initProofBrowser();
  });
})();
