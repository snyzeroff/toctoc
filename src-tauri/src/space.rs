//! La barre latérale partagée : canaux et dossiers (imbriqués), avec couleur et icône.
//!
//! Même principe que les listes : chaque élément porte l'heure de sa dernière modification,
//! les deux ordinateurs s'envoient l'arbre entier et gardent, élément par élément, la version
//! la plus récente. Les éléments supprimés restent en « pierre tombale ».
use serde::{Deserialize, Serialize};
use std::path::Path;

pub const GENERAL: &str = "general";
const MAX_NODES: usize = 400;
const MAX_DEPTH: usize = 8;
const MAX_NAME: usize = 60;

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Node {
    pub id: String,
    /// channel | folder
    pub kind: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub parent: Option<String>,
    #[serde(default)]
    pub order: f64,
    /// couleur (#rrggbb) ou rien
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub color: Option<String>,
    /// emoji ou rien
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub icon: Option<String>,
    #[serde(default)]
    pub ts: u64,
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub deleted: bool,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
pub struct Space {
    #[serde(default)]
    pub nodes: Vec<Node>,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "op", rename_all = "lowercase")]
pub enum SpaceOp {
    Create { kind: String, name: String, parent: Option<String> },
    Rename { id: String, name: String },
    /// ranger : dans `parent`, juste avant `before` (ou à la fin)
    Move { id: String, parent: Option<String>, before: Option<String> },
    Style { id: String, color: Option<String>, icon: Option<String> },
    Delete { id: String },
}

fn clean_name(s: &str) -> String {
    s.trim().chars().filter(|c| !c.is_control()).take(MAX_NAME).collect()
}

fn clean_color(c: Option<String>) -> Option<String> {
    c.filter(|c| c.len() == 7 && c.starts_with('#') && c[1..].chars().all(|x| x.is_ascii_hexdigit()))
}

fn clean_icon(i: Option<String>) -> Option<String> {
    i.map(|i| i.trim().chars().take(8).collect::<String>())
        .filter(|i: &String| !i.is_empty() && i.chars().all(|c| !c.is_control() && !c.is_ascii_alphanumeric()))
}

fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 32 && id.chars().all(|c| c.is_ascii_alphanumeric())
}

fn stamp(prev: u64, now: u64) -> u64 {
    now.max(prev + 1)
}

impl Space {
    pub fn load(dir: &Path) -> Self {
        let mut s: Space = std::fs::read(dir.join("space.json"))
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default();
        s.sanitize();
        s
    }

    pub fn save(&self, dir: &Path) {
        if let Ok(json) = serde_json::to_vec_pretty(self) {
            let tmp = dir.join("space.json.tmp");
            if std::fs::write(&tmp, json).is_ok() {
                let _ = std::fs::rename(&tmp, dir.join("space.json"));
            }
        }
    }

    fn get(&self, id: &str) -> Option<&Node> {
        self.nodes.iter().find(|n| n.id == id)
    }

    pub fn live(&self, id: &str) -> Option<&Node> {
        self.get(id).filter(|n| !n.deleted)
    }

    pub fn is_channel(&self, id: &str) -> bool {
        self.live(id).map(|n| n.kind == "channel").unwrap_or(false)
    }

    /// Le dossier `folder` contient-il (à n'importe quelle profondeur) `id` ?
    fn contains(&self, folder: &str, id: &str) -> bool {
        let mut cur = self.get(id).and_then(|n| n.parent.clone());
        let mut guard = 0;
        while let Some(p) = cur {
            if p == folder {
                return true;
            }
            guard += 1;
            if guard > MAX_DEPTH + 2 {
                return true; // boucle : on refuse
            }
            cur = self.get(&p).and_then(|n| n.parent.clone());
        }
        false
    }

    fn depth(&self, id: &str) -> usize {
        let mut d = 0;
        let mut cur = self.get(id).and_then(|n| n.parent.clone());
        while let Some(p) = cur {
            d += 1;
            if d > MAX_DEPTH + 1 {
                break;
            }
            cur = self.get(&p).and_then(|n| n.parent.clone());
        }
        d
    }

    pub fn sanitize(&mut self) {
        self.nodes.retain(|n| valid_id(&n.id) && (n.kind == "channel" || n.kind == "folder"));
        self.nodes.truncate(MAX_NODES * 2);
        // un seul exemplaire par identifiant
        let mut seen = std::collections::HashSet::new();
        self.nodes.retain(|n| seen.insert(n.id.clone()));
        let folders: Vec<String> = self.nodes.iter().filter(|n| n.kind == "folder").map(|n| n.id.clone()).collect();
        for n in self.nodes.iter_mut() {
            n.name = clean_name(&n.name);
            if n.name.is_empty() {
                n.name = if n.kind == "folder" { "Folder".into() } else { "Channel".into() };
            }
            n.color = clean_color(n.color.take());
            n.icon = clean_icon(n.icon.take());
            if !n.order.is_finite() {
                n.order = 0.0;
            }
            // un parent doit être un dossier existant
            if n.parent.as_deref().map(|p| p == n.id || !folders.iter().any(|f| f == p)).unwrap_or(false) {
                n.parent = None;
            }
        }
        for i in 0..self.nodes.len() {
            if self.depth(&self.nodes[i].id) > MAX_DEPTH {
                self.nodes[i].parent = None;
            }
        }
        // « Général » existe toujours et ne se supprime pas
        match self.nodes.iter_mut().find(|n| n.id == GENERAL) {
            Some(g) => {
                g.kind = "channel".into();
                g.deleted = false;
                if g.ts == 0 && g.name == "Général" {
                    g.name = "General".into();
                }
            }
            None => self.nodes.insert(
                0,
                Node {
                    id: GENERAL.into(),
                    kind: "channel".into(),
                    name: "General".into(),
                    parent: None,
                    order: 0.0,
                    color: None,
                    icon: Some("💬".into()),
                    ts: 0,
                    deleted: false,
                },
            ),
        }
    }

    /// Fusionne l'arbre de l'autre ordinateur. Renvoie vrai si quelque chose a changé ici.
    pub fn merge(&mut self, other: &Space) -> bool {
        let mut changed = false;
        for it in &other.nodes {
            let len = self.nodes.len();
            match self.nodes.iter_mut().find(|l| l.id == it.id) {
                Some(l) => {
                    if it.ts > l.ts || (it.ts == l.ts && it != l && it.deleted) {
                        *l = it.clone();
                        changed = true;
                    }
                }
                None if len < MAX_NODES * 2 => {
                    self.nodes.push(it.clone());
                    changed = true;
                }
                None => {}
            }
        }
        if changed {
            self.sanitize();
        }
        changed
    }

    /// Un message est arrivé pour un canal inconnu : on le crée en attendant le vrai nom.
    pub fn ensure_channel(&mut self, id: &str) -> bool {
        if !valid_id(id) || self.get(id).is_some() {
            return false;
        }
        let order = self.next_order(&None);
        self.nodes.push(Node {
            id: id.into(),
            kind: "channel".into(),
            name: "New channel".into(),
            parent: None,
            order,
            color: None,
            icon: None,
            ts: 0,
            deleted: false,
        });
        true
    }

    fn next_order(&self, parent: &Option<String>) -> f64 {
        self.nodes.iter().filter(|n| &n.parent == parent).map(|n| n.order).fold(0.0, f64::max) + 1.0
    }

    /// Applique un changement fait ici. Renvoie l'identifiant concerné si quelque chose a changé.
    pub fn apply(&mut self, op: SpaceOp, now: u64, new_id: String) -> Option<String> {
        match op {
            SpaceOp::Create { kind, name, parent } => {
                if kind != "channel" && kind != "folder" {
                    return None;
                }
                if self.nodes.iter().filter(|n| !n.deleted).count() >= MAX_NODES {
                    return None;
                }
                let parent = parent.filter(|p| self.live(p).map(|n| n.kind == "folder").unwrap_or(false));
                if let Some(p) = &parent {
                    if self.depth(p) + 1 > MAX_DEPTH {
                        return None;
                    }
                }
                let name = clean_name(&name);
                let order = self.next_order(&parent);
                self.nodes.push(Node {
                    id: new_id.clone(),
                    name: if name.is_empty() { if kind == "folder" { "New folder".into() } else { "New channel".into() } } else { name },
                    kind,
                    parent,
                    order,
                    color: None,
                    icon: None,
                    ts: now,
                    deleted: false,
                });
                Some(new_id)
            }
            SpaceOp::Rename { id, name } => {
                let name = clean_name(&name);
                let n = self.nodes.iter_mut().find(|n| n.id == id && !n.deleted)?;
                if name.is_empty() || n.name == name {
                    return None;
                }
                n.name = name;
                n.ts = stamp(n.ts, now);
                Some(id)
            }
            SpaceOp::Style { id, color, icon } => {
                let (color, icon) = (clean_color(color), clean_icon(icon));
                let n = self.nodes.iter_mut().find(|n| n.id == id && !n.deleted)?;
                if n.color == color && n.icon == icon {
                    return None;
                }
                n.color = color;
                n.icon = icon;
                n.ts = stamp(n.ts, now);
                Some(id)
            }
            SpaceOp::Move { id, parent, before } => {
                self.live(&id)?;
                let parent = parent.filter(|p| self.live(p).map(|n| n.kind == "folder").unwrap_or(false));
                // pas de dossier rangé dans lui-même ou dans un de ses sous-dossiers
                if let Some(p) = &parent {
                    if p == &id || self.contains(&id, p) {
                        return None;
                    }
                }
                let mut sibs: Vec<(String, f64)> = self
                    .nodes
                    .iter()
                    .filter(|n| !n.deleted && n.parent == parent && n.id != id)
                    .map(|n| (n.id.clone(), n.order))
                    .collect();
                sibs.sort_by(|a, b| a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal));
                let order = match before.and_then(|b| sibs.iter().position(|s| s.0 == b)) {
                    Some(0) => sibs[0].1 - 1.0,
                    Some(i) => (sibs[i - 1].1 + sibs[i].1) / 2.0,
                    None => sibs.last().map(|s| s.1 + 1.0).unwrap_or(1.0),
                };
                let n = self.nodes.iter_mut().find(|n| n.id == id)?;
                n.parent = parent;
                n.order = order;
                n.ts = stamp(n.ts, now);
                Some(id)
            }
            SpaceOp::Delete { id } => {
                if id == GENERAL {
                    return None;
                }
                let node = self.live(&id)?.clone();
                // un dossier supprimé rend son contenu à son propre parent : on ne perd rien
                if node.kind == "folder" {
                    let base = self.next_order(&node.parent);
                    let mut k = 0.0;
                    for n in self.nodes.iter_mut().filter(|n| n.parent.as_deref() == Some(id.as_str()) && !n.deleted) {
                        n.parent = node.parent.clone();
                        n.order = base + k;
                        k += 1.0;
                        n.ts = stamp(n.ts, now);
                    }
                }
                let n = self.nodes.iter_mut().find(|n| n.id == id)?;
                n.deleted = true;
                n.ts = stamp(n.ts, now);
                Some(id)
            }
        }
    }

    /// Canaux supprimés (pour effacer leurs messages).
    pub fn deleted_channels(&self) -> Vec<String> {
        self.nodes.iter().filter(|n| n.deleted && n.kind == "channel").map(|n| n.id.clone()).collect()
    }

    pub fn name_of(&self, id: &str) -> Option<String> {
        self.live(id).map(|n| n.name.clone())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn op_create(s: &mut Space, kind: &str, name: &str, parent: Option<&str>, id: &str, now: u64) {
        s.apply(SpaceOp::Create { kind: kind.into(), name: name.into(), parent: parent.map(Into::into) }, now, id.into());
    }

    #[test]
    fn general_always_there() {
        let mut s = Space::default();
        s.sanitize();
        assert!(s.is_channel(GENERAL));
        assert_eq!(s.name_of(GENERAL).as_deref(), Some("General"));
        assert!(s.apply(SpaceOp::Delete { id: GENERAL.into() }, 5, "x".into()).is_none());
    }

    #[test]
    fn folders_nest_and_merge() {
        let mut a = Space::default();
        a.sanitize();
        op_create(&mut a, "folder", "Travail", None, "f1", 10);
        op_create(&mut a, "folder", "Projets", Some("f1"), "f2", 11);
        op_create(&mut a, "channel", "Inko", Some("f2"), "c1", 12);
        let mut b = Space::default();
        b.sanitize();
        assert!(b.merge(&a));
        assert_eq!(b.live("c1").unwrap().parent.as_deref(), Some("f2"));
        // pas de dossier dans son propre sous-dossier
        assert!(a.apply(SpaceOp::Move { id: "f1".into(), parent: Some("f2".into()), before: None }, 13, "x".into()).is_none());
        // en même temps : a renomme, b recolore → les deux gagnent sur des champs… du même élément :
        // la dernière modification gagne, des deux côtés pareil
        a.apply(SpaceOp::Rename { id: "c1".into(), name: "Inko app".into() }, 20, "x".into());
        b.apply(SpaceOp::Style { id: "c1".into(), color: Some("#e5484d".into()), icon: Some("🔥".into()) }, 21, "x".into());
        let (a0, b0) = (a.clone(), b.clone());
        a.merge(&b0);
        b.merge(&a0);
        assert_eq!(a, b);
        // supprimer un dossier rend son contenu au parent
        a.apply(SpaceOp::Delete { id: "f2".into() }, 30, "x".into());
        assert_eq!(a.live("c1").unwrap().parent.as_deref(), Some("f1"));
        b.merge(&a);
        assert_eq!(a, b);
        assert!(b.live("f2").is_none());
    }

    #[test]
    fn move_before() {
        let mut s = Space::default();
        s.sanitize();
        op_create(&mut s, "channel", "A", None, "a", 1);
        op_create(&mut s, "channel", "B", None, "b", 2);
        s.apply(SpaceOp::Move { id: "b".into(), parent: None, before: Some("a".into()) }, 3, "x".into());
        let mut roots: Vec<&Node> = s.nodes.iter().filter(|n| n.parent.is_none()).collect();
        roots.sort_by(|x, y| x.order.partial_cmp(&y.order).unwrap());
        let order: Vec<&str> = roots.iter().map(|n| n.id.as_str()).collect();
        assert!(order.iter().position(|x| *x == "b") < order.iter().position(|x| *x == "a"));
    }

    #[test]
    fn rejects_bad_input() {
        let mut s = Space { nodes: vec![] };
        s.nodes.push(Node { id: "../x".into(), kind: "channel".into(), name: "x".into(), parent: None, order: 0.0, color: Some("red".into()), icon: None, ts: 0, deleted: false });
        s.nodes.push(Node { id: "a".into(), kind: "folder".into(), name: "".into(), parent: Some("a".into()), order: f64::NAN, color: Some("#12345z".into()), icon: Some("abc".into()), ts: 0, deleted: false });
        s.sanitize();
        let a = s.live("a").unwrap();
        assert!(s.live("../x").is_none());
        assert_eq!(a.parent, None);
        assert_eq!(a.color, None);
        assert_eq!(a.icon, None);
        assert_eq!(a.order, 0.0);
    }
}
