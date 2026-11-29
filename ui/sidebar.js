// Barre latérale : canaux et dossiers (imbriqués), couleurs, icônes, glisser-déposer.
window.TocSidebar = (() => {
  const { invoke, icon, toast } = Toc;
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  const COLORS = ["#8e8e93", "#e5484d", "#f5a524", "#e8c40c", "#30b55c", "#14b8a6", "#3f8bff", "#5b6cff", "#8e5cff", "#ff6fb1"];
  const EMOJIS = ["💬", "📁", "⭐", "🔥", "💡", "📌", "📚", "💼", "🏠", "🎮", "🎵", "🎬", "✈️", "🍕", "🛒", "❤️", "🧪", "💻", "📷", "🎨", "🗓️", "✅", "🐱", "⚽", "🚀", "🌱", "🎉", "🔒"];
  const FOLDER_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 7.5A2.5 2.5 0 015.5 5h4.2a2 2 0 011.5.7l1.1 1.3h6.2A2.5 2.5 0 0121 9.5v8a2.5 2.5 0 01-2.5 2.5h-13A2.5 2.5 0 013 17.5z"/></svg>';
  const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // dossiers repliés : propre à cet ordinateur
  const load = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  };
  const store = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  };

  const op = (o) => invoke("space_op", { op: o }).catch((err) => toast(String(err)));

  class Sidebar {
    constructor(el, { onSelect }) {
      this.el = el;
      this.onSelect = onSelect;
      this.data = null;
      this.closed = new Set(load("toc-folders-closed", []));
      this.renaming = null;
      el.innerHTML = `
        <div class="sb-head">
          <span class="sb-label">Channels</span>
          <button class="sb-plus" title="New channel or folder">+</button>
        </div>
        <div class="sb-tree" role="tree"></div>`;
      this.tree = el.querySelector(".sb-tree");
      el.querySelector(".sb-plus").onclick = (e) => this.menu(e, null, true);
      this.tree.addEventListener("click", (e) => this.click(e));
      this.tree.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        const row = e.target.closest(".sb-row");
        this.menu(e, row ? this.node(row.dataset.id) : null);
      });
      this.tree.addEventListener("dblclick", (e) => {
        const row = e.target.closest(".sb-row");
        if (row && !e.target.closest(".sb-twisty")) this.rename(row.dataset.id);
      });
      this.dnd();
    }

    node(id) {
      return this.data?.space.nodes.find((n) => n.id === id && !n.deleted);
    }
    kids(parent) {
      return this.data.space.nodes
        .filter((n) => !n.deleted && (n.parent || null) === parent)
        .sort((a, b) => a.order - b.order);
    }
    /** nombre de non-lus d'un dossier (somme de ses canaux) */
    count(n) {
      if (n.kind === "channel") return this.data.unread[n.id] || 0;
      return this.kids(n.id).reduce((s, k) => s + this.count(k), 0);
    }

    render(data) {
      this.data = data;
      // un renommage en cours survit au redessin
      const live = this.tree.querySelector(".sb-rename:not(.done)");
      const keep = live ? { id: live.closest(".sb-row")?.dataset.id, value: live.value, s: live.selectionStart, e: live.selectionEnd } : null;
      if (live) live.onblur = null;
      const rows = [];
      const walk = (parent, depth) => {
        for (const n of this.kids(parent)) {
          rows.push(this.row(n, depth));
          if (n.kind === "folder" && !this.closed.has(n.id)) walk(n.id, depth + 1);
        }
      };
      walk(null, 0);
      this.tree.innerHTML = rows.join("") + '<div class="sb-end" data-drop="root"></div>';
      if (keep?.id && this.node(keep.id)) this.rename(keep.id, keep);
      else if (this.renaming && this.node(this.renaming)) {
        const id = this.renaming;
        this.renaming = null;
        this.rename(id);
      }
    }

    glyph(n) {
      const c = n.color ? ` style="color:${n.color}"` : "";
      if (n.icon) return `<span class="sb-ico emoji"${n.color ? ` style="background:color-mix(in srgb, ${n.color} 30%, transparent)"` : ""}>${esc(n.icon)}</span>`;
      if (n.kind === "folder") return `<span class="sb-ico folder"${c}>${FOLDER_SVG}</span>`;
      return `<span class="sb-ico hash"${c}>#</span>`;
    }

    row(n, depth) {
      const folder = n.kind === "folder";
      const open = folder && !this.closed.has(n.id);
      const count = this.count(n);
      const active = !folder && n.id === this.data.active;
      const tint = n.color ? ` style="--tint:${n.color}"` : "";
      return `<div class="sb-row ${n.kind}${active ? " active" : ""}${n.color ? " tinted" : ""}" data-id="${n.id}" draggable="true"
          role="treeitem" ${folder ? `aria-expanded="${open}"` : ""} style="padding-left:${6 + depth * 14}px" ${tint}>
        ${folder ? `<button class="sb-twisty${open ? " open" : ""}" tabindex="-1">${CHEVRON}</button>` : '<span class="sb-twisty-pad"></span>'}
        ${this.glyph(n)}
        <span class="sb-name">${esc(n.name)}</span>
        ${count && !(folder && open) ? `<span class="sb-badge">${count > 99 ? "99+" : count}</span>` : ""}
        <button class="sb-more" title="Options" tabindex="-1">⋯</button>
      </div>`;
    }

    toggle(id, open) {
      if (open ?? this.closed.has(id)) this.closed.delete(id);
      else this.closed.add(id);
      store("toc-folders-closed", [...this.closed]);
      this.render(this.data);
    }

    click(e) {
      const row = e.target.closest(".sb-row");
      if (!row) return;
      const n = this.node(row.dataset.id);
      if (!n) return;
      if (e.target.closest(".sb-more")) return this.menu(e, n);
      if (n.kind === "folder") return this.toggle(n.id);
      this.onSelect(n.id);
    }

    // ───────── créer, renommer, supprimer ─────────
    async create(kind, parent) {
      const id = await op({ op: "create", kind, name: kind === "folder" ? "New folder" : "New channel", parent });
      if (!id) return;
      if (parent) this.closed.delete(parent);
      if (kind === "channel") await this.onSelect(id);
      this.renaming = id;
      if (this.node(id)) this.render(this.data); // déjà arrivé
    }

    rename(id, keep = null) {
      const row = this.tree.querySelector(`.sb-row[data-id="${id}"]`);
      const n = this.node(id);
      if (!row || !n) return;
      const span = row.querySelector(".sb-name");
      const inp = document.createElement("input");
      inp.className = "sb-rename";
      inp.value = n.name;
      inp.maxLength = 60;
      span.replaceWith(inp);
      row.draggable = false;
      inp.focus();
      if (keep) {
        inp.value = keep.value;
        inp.setSelectionRange(keep.s, keep.e);
      } else inp.select();
      let done = false;
      const end = (save) => {
        if (done) return;
        done = true;
        inp.classList.add("done");
        const name = inp.value.trim();
        // on remet tout de suite le nom à sa place (la confirmation suit)
        span.textContent = save && name ? name : n.name;
        inp.replaceWith(span);
        row.draggable = true;
        if (save && name && name !== n.name) op({ op: "rename", id, name });
      };
      inp.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === "Enter") end(true);
        else if (e.key === "Escape") end(false);
      };
      inp.onblur = () => end(true);
      inp.onclick = (e) => e.stopPropagation();
    }

    confirmDelete(n) {
      const folder = n.kind === "folder";
      const text = folder
        ? `Delete the folder “${esc(n.name)}”? Its contents move up one level, nothing is lost.`
        : `Delete the channel “${esc(n.name)}”? Its messages will be deleted <b>for both of you</b>.`;
      const ov = document.createElement("div");
      ov.className = "draw-overlay sb-confirm";
      ov.innerHTML = `<div class="sb-dialog"><p>${text}</p>
        <div class="sb-dialog-btns"><button class="chip" data-a="no">Cancel</button><button class="chip danger" data-a="yes">Delete</button></div></div>`;
      const close = () => ov.remove();
      ov.onclick = (e) => {
        const a = e.target.closest("button")?.dataset.a;
        if (a === "yes") op({ op: "delete", id: n.id });
        if (a || e.target === ov) close();
      };
      document.body.append(ov);
      ov.querySelector('[data-a="no"]').focus();
    }

    // ───────── menu contextuel ─────────
    menu(e, n, fromPlus = false) {
      e.preventDefault();
      e.stopPropagation();
      document.querySelector(".sb-menu")?.remove();
      const items = [];
      const parentForNew = n?.kind === "folder" ? n.id : null;
      if (!n || n.kind === "folder" || fromPlus) {
        items.push(["channel", n?.kind === "folder" ? "New channel here" : "New channel", () => this.create("channel", parentForNew)]);
        items.push(["folder", n?.kind === "folder" ? "New folder here" : "New folder", () => this.create("folder", parentForNew)]);
      }
      if (n) {
        if (items.length) items.push(["-"]);
        items.push(["rename", "Rename", () => this.rename(n.id)]);
        items.push(["style", "Colour and icon…", () => this.style(n, e)]);
        items.push(["move", "Move to", null]);
        if (n.id !== "general") {
          items.push(["-"]);
          items.push(["delete", n.kind === "folder" ? "Delete folder" : "Delete channel", () => this.confirmDelete(n), true]);
        }
      }
      const m = document.createElement("div");
      m.className = "sb-menu";
      for (const [key, label, fn, danger] of items) {
        if (key === "-") {
          m.insertAdjacentHTML("beforeend", "<hr>");
          continue;
        }
        const b = document.createElement("button");
        b.textContent = label;
        if (danger) b.className = "danger";
        if (key === "move") {
          b.className = "has-sub";
          b.innerHTML = label + '<span class="sub-arrow">›</span>';
          const open = () => this.moveMenu(m, b, n);
          b.onmouseenter = open;
          b.onclick = open;
        } else {
          b.onmouseenter = () => document.querySelector(".sb-submenu")?.remove();
          b.onclick = () => {
            m.remove();
            document.querySelector(".sb-submenu")?.remove();
            fn();
          };
        }
        m.append(b);
      }
      document.body.append(m);
      const r = m.getBoundingClientRect();
      m.style.left = Math.min(e.clientX, innerWidth - r.width - 8) + "px";
      m.style.top = Math.min(e.clientY, innerHeight - r.height - 8) + "px";
      const away = (ev) => {
        const sub = document.querySelector(".sb-submenu");
        if (!m.contains(ev.target) && !sub?.contains(ev.target)) {
          m.remove();
          sub?.remove();
          removeEventListener("mousedown", away, true);
          removeEventListener("keydown", escKey, true);
        }
      };
      const escKey = (ev) => ev.key === "Escape" && away({ target: document.body });
      setTimeout(() => {
        addEventListener("mousedown", away, true);
        addEventListener("keydown", escKey, true);
      });
    }

    /** Sous-menu « Move to » : la racine et tous les dossiers (sauf lui-même et ce qu'il contient). */
    moveMenu(menu, btn, n) {
      document.querySelector(".sb-submenu")?.remove();
      const inside = (id) => {
        // id est-il n lui-même ou rangé sous n ?
        let cur = this.node(id);
        let guard = 0;
        while (cur && guard++ < 20) {
          if (cur.id === n.id) return true;
          cur = cur.parent ? this.node(cur.parent) : null;
        }
        return false;
      };
      const sub = document.createElement("div");
      sub.className = "sb-menu sb-submenu";
      const add = (label, parent, depth, current) => {
        const b = document.createElement("button");
        b.style.paddingLeft = 10 + depth * 14 + "px";
        b.innerHTML = label + (current ? '<span class="sub-check">✓</span>' : "");
        if (current) b.classList.add("current");
        b.onclick = () => {
          sub.remove();
          menu.remove();
          if (!current) {
            if (parent) {
              this.closed.delete(parent);
              store("toc-folders-closed", [...this.closed]);
            }
            op({ op: "move", id: n.id, parent, before: null });
          }
        };
        sub.append(b);
      };
      add("Top level", null, 0, !n.parent);
      const walk = (parent, depth) => {
        for (const f of this.kids(parent).filter((k) => k.kind === "folder")) {
          if (inside(f.id)) continue;
          add((f.icon ? esc(f.icon) + " " : "📁 ") + esc(f.name), f.id, depth, n.parent === f.id);
          walk(f.id, depth + 1);
        }
      };
      walk(null, 1);
      if (sub.children.length === 1) sub.insertAdjacentHTML("beforeend", '<div class="sub-empty">No folders yet</div>');
      document.body.append(sub);
      const mr = menu.getBoundingClientRect();
      const br = btn.getBoundingClientRect();
      const sr = sub.getBoundingClientRect();
      let left = mr.right - 4;
      if (left + sr.width > innerWidth - 8) left = mr.left - sr.width + 4;
      sub.style.left = Math.max(8, left) + "px";
      sub.style.top = Math.max(8, Math.min(br.top - 5, innerHeight - sr.height - 8)) + "px";
    }

    // ───────── couleur et icône ─────────
    style(n, e) {
      document.querySelector(".sb-style")?.remove();
      const p = document.createElement("div");
      p.className = "sb-style";
      let cur = { color: n.color || null, icon: n.icon || null };
      const draw = () => {
        p.innerHTML = `<div class="sb-style-title">${esc(n.name)}</div>
          <div class="sb-style-label">Colour</div>
          <div class="sb-colors">
            <button data-color="" class="none${cur.color ? "" : " on"}" title="Default"></button>
            ${COLORS.map((c) => `<button data-color="${c}" style="--c:${c}" class="${cur.color === c ? "on" : ""}"></button>`).join("")}
          </div>
          <div class="sb-style-label">Icon</div>
          <div class="sb-emojis">
            <button data-icon="" class="${cur.icon ? "" : "on"}" title="Default">${n.kind === "folder" ? FOLDER_SVG : "#"}</button>
            ${EMOJIS.map((i) => `<button data-icon="${i}" class="${cur.icon === i ? "on" : ""}">${i}</button>`).join("")}
          </div>
          <div class="sb-style-own"><input maxlength="8" placeholder="or type an emoji" value="${cur.icon && !EMOJIS.includes(cur.icon) ? esc(cur.icon) : ""}"></div>
          <div class="sb-style-foot"><button class="pill-btn" data-done>Done</button></div>`;
        const own = p.querySelector(".sb-style-own input");
        own.onchange = () => apply({ icon: own.value.trim() || null });
        own.onkeydown = (ev) => ev.key === "Enter" && own.blur();
      };
      const apply = (patch) => {
        cur = { ...cur, ...patch };
        op({ op: "style", id: n.id, color: cur.color, icon: cur.icon });
        draw();
      };
      draw();
      p.addEventListener("click", (ev) => {
        const b = ev.target.closest("button");
        if (!b) return;
        if (b.hasAttribute("data-done")) return close();
        if (b.dataset.color !== undefined) apply({ color: b.dataset.color || null });
        if (b.dataset.icon !== undefined) apply({ icon: b.dataset.icon || null });
      });
      document.body.append(p);
      const r = p.getBoundingClientRect();
      p.style.left = Math.max(8, Math.min(e.clientX, innerWidth - r.width - 8)) + "px";
      p.style.top = Math.max(8, Math.min(e.clientY, innerHeight - r.height - 8)) + "px";
      const away = (ev) => !p.contains(ev.target) && close();
      const escKey = (ev) => ev.key === "Escape" && close();
      function close() {
        p.remove();
        removeEventListener("mousedown", away, true);
        removeEventListener("keydown", escKey, true);
      }
      setTimeout(() => {
        addEventListener("mousedown", away, true);
        addEventListener("keydown", escKey, true);
      });
    }

    // ───────── glisser-déposer pour ranger ─────────
    dnd() {
      let dragId = null;
      const clear = () => this.tree.querySelectorAll(".drop-before,.drop-after,.drop-into").forEach((x) => x.classList.remove("drop-before", "drop-after", "drop-into"));
      const zone = (row, e) => {
        const r = row.getBoundingClientRect();
        const y = (e.clientY - r.top) / r.height;
        if (row.classList.contains("folder")) return y < 0.25 ? "before" : y > 0.75 && !row.querySelector(".sb-twisty.open") ? "after" : "into";
        return y < 0.5 ? "before" : "after";
      };
      this.tree.addEventListener("dragstart", (e) => {
        const row = e.target.closest(".sb-row");
        if (!row) return;
        dragId = row.dataset.id;
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", dragId);
        row.classList.add("dragging");
      });
      this.tree.addEventListener("dragend", () => {
        dragId = null;
        clear();
        this.tree.querySelector(".dragging")?.classList.remove("dragging");
      });
      this.tree.addEventListener("dragover", (e) => {
        if (!dragId) return;
        e.preventDefault();
        e.stopPropagation();
        clear();
        const row = e.target.closest(".sb-row");
        if (!row) return this.tree.querySelector(".sb-end")?.classList.add("drop-before");
        if (row.dataset.id === dragId) return;
        row.classList.add("drop-" + zone(row, e));
      });
      this.tree.addEventListener("drop", (e) => {
        if (!dragId) return;
        e.preventDefault();
        e.stopPropagation();
        const id = dragId;
        clear();
        const row = e.target.closest(".sb-row");
        if (!row) return op({ op: "move", id, parent: null, before: null });
        const target = this.node(row.dataset.id);
        if (!target || target.id === id) return;
        const z = zone(row, e);
        if (z === "into") {
          this.closed.delete(target.id);
          store("toc-folders-closed", [...this.closed]);
          return op({ op: "move", id, parent: target.id, before: null });
        }
        const parent = target.parent || null;
        let before = target.id;
        if (z === "after") {
          const sibs = this.kids(parent).filter((n) => n.id !== id);
          const i = sibs.findIndex((n) => n.id === target.id);
          before = sibs[i + 1]?.id || null;
        }
        op({ op: "move", id, parent, before });
      });
    }
  }
  return Sidebar;
})();
