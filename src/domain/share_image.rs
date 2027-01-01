//! The picture of a shared result, `/r/{code}/og.png`: a 1200×630 card for link previews and downloads.
//!
//! The card is an SVG drawn here and rendered in process by resvg. Its text uses only the fonts bundled in
//! `resources/fonts`, never the system's, so it looks the same on every machine. Colors come from
//! `resources/css/tokens.css` (the light theme) and the logo from `brand/lockup.svg`, so a rebrand reaches it too.
//!
//! The map on it is the server's own fixed layout, not the projection the visitor was looking at: see
//! [`projection`](super::projection).

use std::sync::LazyLock;

use resvg::tiny_skia::{Pixmap, Transform};
use resvg::usvg::{FontdbResolver, Node, Options, Resolvers, Tree, fontdb};

use super::dataset::{Family, dataset};
use super::explore::{Match, Placement, WRAP_UP_MATCHES};
use super::projection::{Point, anchor_points, place_on_map};
use super::share::shared_title;

pub const WIDTH: u32 = 1200;
pub const HEIGHT: u32 = 630;

const SANS: &str = "Mona Sans";
const MONO: &str = "IBM Plex Mono";

/// The anchors named on the map, for bearings: familiar, and spread over the whole layout.
const LANDMARKS: [&str; 10] = [
    "communist",
    "populist",
    "progressive",
    "liberal",
    "centrist",
    "neoliberal",
    "libertarian",
    "conservative",
    "maga",
    "christnat",
];
const LANDMARK_SIZE: f64 = 17.0;
const LANDMARK_RADIUS: f64 = 7.0;
const MARKER_SIZE: f64 = 19.0;
const MARKER_RADIUS: f64 = 9.0;
/// Longest name the map's marker carries; the heading has the full one. As in `sharedMapLabel`.
const MARKER_NAME_CHARS: usize = 20;

/// The map's frame.
const MAP: Rect = Rect {
    x: 32.0,
    y: 32.0,
    w: 668.0,
    h: 566.0,
};
/// Room kept between the outermost anchors and the map's frame.
const MAP_PADDING: f64 = 48.0;

/// The card beside the map, and the column its text sits in.
const CARD: Rect = Rect {
    x: 724.0,
    y: 32.0,
    w: 444.0,
    h: 566.0,
};
const LEFT: f64 = CARD.x + 36.0;
const RIGHT: f64 = CARD.x + CARD.w - 36.0;

/// The card as a PNG.
pub fn render(name: Option<&str>, placement: &Placement) -> Vec<u8> {
    let tree = parse(&draw(name, placement)).expect("the card is well-formed: its text is escaped and measured first");
    let mut pixmap = Pixmap::new(WIDTH, HEIGHT).expect("the card has a size");
    resvg::render(&tree, Transform::identity(), &mut pixmap.as_mut());
    pixmap.encode_png().expect("PNG encoding to memory does not fail")
}

fn draw(name: Option<&str>, placement: &Placement) -> String {
    // A name the bundled fonts cannot draw in full, such as one in Chinese, would come out as empty boxes.
    let name = name.filter(|n| text_width(n, 600, MARKER_SIZE).is_some());
    let (bg, panel, line) = (token("--bg"), token("--panel"), token("--line"));
    let Rect { x, y, w, h } = CARD;
    format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" width="{WIDTH}" height="{HEIGHT}">
<rect width="{WIDTH}" height="{HEIGHT}" fill="{bg}"/>
{map}
<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{panel}" stroke="{line}" stroke-width="2"/>
{card}
</svg>"#,
        map = draw_map(name, placement),
        card = draw_card(name, placement),
    )
}

fn draw_map(name: Option<&str>, placement: &Placement) -> String {
    let anchors = anchor_points();
    let to_map = map_view(anchors);
    let you = to_map.apply(place_on_map(&placement.anchor_distances, anchors));
    let landmarks: Vec<(&str, Family, Point)> = dataset()
        .anchors()
        .zip(anchors)
        .filter(|(a, _)| LANDMARKS.contains(&a.raw.id.as_str()))
        .map(|(a, &p)| (a.raw.label.as_str(), a.raw.family, to_map.apply(p)))
        .collect();

    // The result's own label is placed first, clear of every dot, then each landmark's around what is there. A
    // landmark with no free side is left off: the map is for bearings, and overlapping text helps nobody.
    let mut taken: Vec<Rect> = landmarks
        .iter()
        .map(|&(_, _, p)| Rect::around(p, LANDMARK_RADIUS))
        .collect();
    taken.push(Rect::around(you, MARKER_RADIUS));
    let ink = token("--ink");
    // A name too wide for any free side gives way to "Shared result".
    let marker_label = [name.filter(|n| n.chars().count() <= MARKER_NAME_CHARS), None]
        .into_iter()
        .find_map(|name| {
            let title = shared_title(name);
            let at = place_label(&title, 600, MARKER_SIZE, you, MARKER_RADIUS, &mut taken)?;
            Some(map_text(&title, 600, MARKER_SIZE, at, ink))
        })
        .unwrap_or_default();
    let landmarks: String = landmarks
        .iter()
        .filter_map(|&(label, family, [x, y])| {
            let at = place_label(label, 500, LANDMARK_SIZE, [x, y], LANDMARK_RADIUS, &mut taken)?;
            let text = map_text(label, 500, LANDMARK_SIZE, at, token("--muted"));
            let fill = family_color(family);
            Some(format!(
                r#"<circle cx="{x:.1}" cy="{y:.1}" r="{LANDMARK_RADIUS}" fill="{fill}"/>{text}"#
            ))
        })
        .collect();

    let Rect { x, y, w, h } = MAP;
    let [cx, cy] = you;
    let area = placement.uncertainty_radius * to_map.scale;
    let (bg, line, faint) = (token("--bg"), token("--line"), token("--faint"));
    format!(
        r#"<defs>
<pattern id="grid" x="{x}" y="{y}" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="12" cy="17" r="1.2" fill="{faint}"/></pattern>
<clipPath id="map"><rect x="{x}" y="{y}" width="{w}" height="{h}"/></clipPath>
</defs>
<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="url(#grid)" stroke="{line}" stroke-width="2"/>
<circle cx="{cx:.1}" cy="{cy:.1}" r="{area:.1}" clip-path="url(#map)" fill="{ink}" fill-opacity=".08" stroke="{ink}" stroke-opacity=".45" stroke-width="2" stroke-dasharray="7 5"/>
{landmarks}
<circle cx="{cx:.1}" cy="{cy:.1}" r="{MARKER_RADIUS}" fill="{ink}" stroke="{bg}" stroke-width="3"/>
{marker_label}"#
    )
}

fn draw_card(name: Option<&str>, placement: &Placement) -> String {
    let (ink, muted, line, chip) = (token("--ink"), token("--muted"), token("--line"), token("--chip"));
    // The lockup's shapes without its own <svg> tag, whose viewBox cuts off the tops of the wordmark's tall letters.
    let (_, lockup) = include_str!("../../brand/lockup.svg")
        .split_once('>')
        .expect("lockup.svg opens with its <svg> tag");
    let (size, lines) = heading(name);
    let heading: String = lines
        .iter()
        .enumerate()
        .map(|(i, text)| text_at(text, 700, size, [LEFT, 176.0 + i as f64 * size * 1.15], ink))
        .collect();

    let closest = &placement.closest_ideologies[..placement.closest_ideologies.len().min(WRAP_UP_MATCHES)];
    let (size, labels) = match_labels(closest);
    let matches: String = closest
        .iter()
        .zip(&labels)
        .enumerate()
        .map(|(i, (m, label))| {
            let y = 326.0 + i as f64 * 68.0;
            let color = family_color(m.family);
            let bar = (RIGHT - LEFT) * m.affinity;
            format!(
                r#"<circle cx="{dot}" cy="{dot_y}" r="7" fill="{color}"/>{label}{percent}
<rect x="{LEFT}" y="{bar_y}" width="{track}" height="6" fill="{chip}"/><rect x="{LEFT}" y="{bar_y}" width="{bar:.1}" height="6" fill="{color}"/>"#,
                dot = LEFT + 7.0,
                dot_y = y - 8.0,
                label = text_at(label, 600, size, [LEFT + MATCH_INDENT, y], ink),
                percent = text_end(&format!("{:.0}%", m.affinity * 100.0), 24.0, [RIGHT, y], ink),
                bar_y = y + 16.0,
                track = RIGHT - LEFT,
            )
        })
        .collect();

    let axes = format!("{} of {} axes", placement.scored_axes, placement.total_axes);
    format!(
        r#"<svg x="{LEFT}" y="64" width="232" height="48" viewBox="0 0 314.77 65" fill="{ink}">{lockup}
{heading}{subheading}{matches}
<rect x="{LEFT}" y="530" width="{rule}" height="2" fill="{line}"/>
{note}{axes}"#,
        subheading = text_at("Closest ideologies", 500, 18.0, [LEFT, 280.0], muted),
        rule = RIGHT - LEFT,
        note = text_at("Approximate placement", 500, 17.0, [LEFT, 565.0], muted),
        axes = text_end(&axes, 17.0, [RIGHT, 565.0], muted),
    )
}

/// The heading's size and lines: as large as fits the card in at most two lines. A name that is one long word is cut.
fn heading(name: Option<&str>) -> (f64, Vec<String>) {
    let title = shared_title(name);
    let fits = |text: &str, size| text_width(text, 700, size).is_some_and(|w| w <= RIGHT - LEFT);
    for size in [44.0, 38.0, 32.0, 28.0] {
        let mut lines: Vec<String> = Vec::new();
        for word in title.split_whitespace() {
            match lines.last_mut() {
                Some(line) if fits(&format!("{line} {word}"), size) => *line = format!("{line} {word}"),
                _ => lines.push(word.to_owned()),
            }
        }
        if lines.len() <= 2 && lines.iter().all(|line| fits(line, size)) {
            return (size, lines);
        }
    }
    let size = 28.0;
    let mut short = name.unwrap_or_default().to_owned();
    loop {
        let line = shared_title(Some(&format!("{}…", short.trim_end())));
        if short.pop().is_none() || fits(&line, size) {
            return (size, vec![line]);
        }
    }
}

/// Where a match's label starts, past its family dot.
const MATCH_INDENT: f64 = 26.0;

/// The matches' labels at one size that fits them all beside their percentages. A label too long even for the
/// smallest size loses its parenthetical, as in "Neoreactionary (Dark Enlightenment)".
fn match_labels(matches: &[Match]) -> (f64, Vec<&str>) {
    const SMALLEST: f64 = 18.0;
    let room = RIGHT - LEFT - MATCH_INDENT - 70.0;
    let fits = |text: &str, size| text_width(text, 600, size).is_some_and(|w| w <= room);
    let labels: Vec<&str> = matches
        .iter()
        .map(|m| match m.label.split_once(" (") {
            Some((short, _)) if !fits(&m.label, SMALLEST) => short,
            _ => m.label.as_str(),
        })
        .collect();
    let size = [24.0, 22.0, 20.0]
        .into_iter()
        .find(|&size| labels.iter().all(|label| fits(label, size)))
        .unwrap_or(SMALLEST);
    (size, labels)
}

/// From map units to the card's pixels.
struct View {
    scale: f64,
    center: Point,
}

impl View {
    fn apply(&self, [x, y]: Point) -> Point {
        [
            MAP.x + MAP.w / 2.0 + (x - self.center[0]) * self.scale,
            MAP.y + MAP.h / 2.0 - (y - self.center[1]) * self.scale,
        ]
    }
}

/// The view that fits every anchor in the map's frame. A result is a mean of anchors, so it always fits too.
fn map_view(anchors: &[Point]) -> View {
    let range = |k: usize| {
        let low = anchors.iter().map(|p| p[k]).fold(f64::INFINITY, f64::min);
        let high = anchors.iter().map(|p| p[k]).fold(f64::NEG_INFINITY, f64::max);
        (low, high)
    };
    let ((left, right), (bottom, top)) = (range(0), range(1));
    let scale = |room: f64, span: f64| (room - 2.0 * MAP_PADDING) / span;
    View {
        scale: scale(MAP.w, right - left).min(scale(MAP.h, top - bottom)),
        center: [(left + right) / 2.0, (bottom + top) / 2.0],
    }
}

#[derive(Debug, Clone, Copy)]
struct Rect {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

impl Rect {
    fn around([x, y]: Point, radius: f64) -> Self {
        Self {
            x: x - radius,
            y: y - radius,
            w: 2.0 * radius,
            h: 2.0 * radius,
        }
    }

    fn overlaps(&self, other: &Self) -> bool {
        self.x < other.x + other.w
            && other.x < self.x + self.w
            && self.y < other.y + other.h
            && other.y < self.y + self.h
    }

    fn inside(&self, other: &Self) -> bool {
        self.x >= other.x
            && self.y >= other.y
            && self.x + self.w <= other.x + other.w
            && self.y + self.h <= other.y + other.h
    }
}

/// Find a free side of a dot for its label and take it: right, left, above, below, then the corners. Returns the
/// start of the text's baseline.
fn place_label(text: &str, weight: u16, size: f64, [x, y]: Point, radius: f64, taken: &mut Vec<Rect>) -> Option<Point> {
    let (w, h) = (text_width(text, weight, size)?, size * 1.2);
    let gap = radius + 6.0;
    let (right, left, middle) = (x + gap, x - gap - w, x - w / 2.0);
    let (above, below, level) = (y - gap - h, y + gap, y - h / 2.0);
    let spot = [
        (right, level),
        (left, level),
        (middle, above),
        (middle, below),
        (x, above),
        (x, below),
        (x - w, above),
        (x - w, below),
    ]
    .into_iter()
    .map(|(x, y)| Rect { x, y, w, h })
    .find(|spot| spot.inside(&MAP) && !taken.iter().any(|t| t.overlaps(spot)))?;
    taken.push(spot);
    Some([spot.x, spot.y + size * 0.95])
}

/// The width of a line of text, or `None` when the bundled fonts lack one of its characters.
fn text_width(text: &str, weight: u16, size: f64) -> Option<f64> {
    let line = text_at(text, weight, size, [0.0, 0.0], "#000");
    let tree = parse(&format!(
        r#"<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1">{line}</svg>"#
    ))?;
    let [Node::Text(text)] = tree.root().children() else {
        return None;
    };
    let mut glyphs = text.layouted().iter().flat_map(|span| &span.positioned_glyphs);
    // Glyph 0 is the box a font draws for a character it does not have.
    glyphs
        .all(|glyph| glyph.id.0 != 0)
        .then(|| f64::from(text.bounding_box().width()))
}

fn text_at(text: &str, weight: u16, size: f64, [x, y]: Point, fill: &str) -> String {
    format!(
        r#"<text x="{x:.1}" y="{y:.1}" font-family="{SANS}" font-weight="{weight}" font-size="{size}" fill="{fill}">{}</text>"#,
        escape(text)
    )
}

/// A number that ends at `x`, in the mono face every number uses.
fn text_end(text: &str, size: f64, [x, y]: Point, fill: &str) -> String {
    format!(
        r#"<text x="{x}" y="{y}" text-anchor="end" font-family="{MONO}" font-weight="500" font-size="{size}" fill="{fill}">{}</text>"#,
        escape(text)
    )
}

/// Text on the map, with an outline of the background so the grid and the rough area's edge do not run through it.
fn map_text(text: &str, weight: u16, size: f64, at: Point, fill: &str) -> String {
    format!(
        r#"<g stroke="{}" stroke-width="5" stroke-linejoin="round" paint-order="stroke">{}</g>"#,
        token("--bg"),
        text_at(text, weight, size, at, fill)
    )
}

fn escape(text: &str) -> String {
    text.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;")
}

fn parse(svg: &str) -> Option<Tree> {
    static FONTS: LazyLock<FontdbResolver> = LazyLock::new(|| {
        FontdbResolver::new(|| {
            let mut fonts = fontdb::Database::new();
            fonts.load_font_data(include_bytes!("../../resources/fonts/MonaSans.ttf").to_vec());
            fonts.load_font_data(include_bytes!("../../resources/fonts/IBMPlexMono-Medium.ttf").to_vec());
            fonts
        })
    });
    let resolvers = Resolvers {
        font: &*FONTS,
        ..Resolvers::default()
    };
    Tree::from_str(svg, &Options::default(), &resolvers).ok()
}

fn family_color(family: Family) -> &'static str {
    token(match family {
        Family::FarLeft => "--fam-far-left",
        Family::Left => "--fam-left",
        Family::CenterLeft => "--fam-center-left",
        Family::Center => "--fam-center",
        Family::CenterRight => "--fam-center-right",
        Family::Right => "--fam-right",
        Family::FarRight => "--fam-far-right",
        Family::Libertarian => "--fam-libertarian",
        Family::CrossCutting => "--fam-cross-cutting",
    })
}

/// A design token's value from `tokens.css`. Its first definition is the light theme's.
fn token(name: &str) -> &'static str {
    const TOKENS: &str = include_str!("../../resources/css/tokens.css");
    let value = TOKENS
        .split_once(&format!("{name}:"))
        .and_then(|(_, rest)| rest.split_once(';'))
        .map(|(value, _)| value.trim())
        .unwrap_or_else(|| panic!("tokens.css has no {name}"));
    match value.strip_prefix("var(").and_then(|v| v.strip_suffix(')')) {
        Some(primitive) => token(primitive),
        None => value,
    }
}
