// LH Multi versi Rust (tao + wry, memakai WebView2 bawaan Windows)
#![windows_subsystem = "windows"]

use std::{fs, path::PathBuf, time::{Duration, Instant}};
use tao::{
    dpi::{LogicalSize, PhysicalPosition, PhysicalSize},
    event::{Event, WindowEvent},
    event_loop::{ControlFlow, EventLoopBuilder, EventLoopProxy},
    window::{Window, WindowBuilder},
};
use wry::{PageLoadEvent, Rect, WebContext, WebView, WebViewBuilder, WebViewBuilderExtWindows};

const URL_GAME: &str = "https://lanternhearth.mendoka.com/play/";
const MAKS: usize = 8;
const GRID: i32 = -1;

enum Pesan {
    Aksi(String),
    Termuat(usize),
    Info(usize, String),
}

#[derive(Default)]
struct Akun {
    ada: bool,
    view: Option<WebView>,
    info: String,
    quest: String,
    kerja: String,
}

struct App {
    window: Window,
    konteks: WebContext,
    proxy: EventLoopProxy<Pesan>,
    bar: WebView,
    dash: WebView,
    akun: Vec<Akun>,
    dilihat: i32, // 0 = dashboard, -1 = grid, 1..8 = satu akun
    fps: u32,
    zoom: f64,
    mute: bool,
    argumen: String,
    file_cfg: PathBuf,
}

fn kotak(x: u32, y: u32, w: u32, h: u32) -> Rect {
    Rect {
        position: PhysicalPosition::new(x as i32, y as i32).into(),
        size: PhysicalSize::new(w.max(1), h.max(1)).into(),
    }
}

// Semua script bot: hanya dipasang sekali per halaman game
fn skrip_bot() -> String {
    [
        "if (location.hostname === 'lanternhearth.mendoka.com' && !window.__lhRust) { window.__lhRust = 1;",
        include_str!("dasar.js"),
        include_str!("../../quest.js"),
        ";",
        include_str!("../../android/extra.js"),
        "\n}",
    ]
    .join("\n")
}

impl App {
    fn js(&self, i: usize, kode: &str) {
        if let Some(v) = &self.akun[i].view {
            let _ = v.evaluate_script(&format!("window.lhBot && {kode}"));
        }
    }

    fn terbuka(&self) -> Vec<usize> {
        (1..=MAKS).filter(|&i| self.akun[i].view.is_some()).collect()
    }

    // Akun yang dikenai tombol bilah: yang sedang dilihat, atau semua
    fn sasaran(&self) -> Vec<usize> {
        if self.dilihat > 0 { vec![self.dilihat as usize] } else { self.terbuka() }
    }

    fn tampak(&self, i: usize) -> bool {
        self.dilihat == GRID || self.dilihat == i as i32
    }

    fn tata_letak(&self) {
        let ukuran = self.window.inner_size();
        let atas = (44.0 * self.window.scale_factor()) as u32;
        let (w, h) = (ukuran.width, ukuran.height.saturating_sub(atas));
        let _ = self.bar.set_bounds(kotak(0, 0, w, atas));
        let _ = self.dash.set_bounds(kotak(0, atas, w, h));
        let _ = self.dash.set_visible(self.dilihat == 0);
        let daftar = self.terbuka();
        let n = daftar.len();
        let kolom = if n <= 1 { 1 } else if n <= 4 { 2 } else if n <= 6 { 3 } else { 4 };
        let baris = if n <= 2 { 1 } else { 2 };
        let (lw, lh) = (w / kolom, h / baris);
        for (k, &i) in daftar.iter().enumerate() {
            if let Some(v) = &self.akun[i].view {
                let k = k as u32;
                let r = if self.dilihat == GRID {
                    kotak((k % kolom) * lw, atas + (k / kolom) * lh, lw.saturating_sub(2), lh.saturating_sub(2))
                } else {
                    kotak(0, atas, w, h)
                };
                let _ = v.set_bounds(r);
                let _ = v.set_visible(self.tampak(i));
            }
        }
    }

    // Akun yang tidak tampak: game dijalankan pakai timer dan digambar jarang
    fn atur_fps(&self) {
        for i in self.terbuka() {
            let tampak = self.tampak(i);
            self.js(i, &format!("lhBot.latar({})", !tampak));
            self.js(i, &format!("lhBot.fps({})", if tampak { self.fps } else { 5 }));
        }
    }

    fn lihat(&mut self, i: i32) {
        self.dilihat = if i > 0 && self.akun[i as usize].view.is_none() { 0 } else { i };
        self.tata_letak();
        self.atur_fps();
    }

    fn buka(&mut self, i: usize) {
        if self.akun[i].view.is_some() {
            return;
        }
        let (p1, p2) = (self.proxy.clone(), self.argumen.clone());
        let hasil = WebViewBuilder::new_with_web_context(&mut self.konteks)
            // Profil terpisah: login tiap akun tidak saling menimpa
            .with_profile_name(format!("akun{i}"))
            .with_additional_browser_args(p2)
            .with_initialization_script(include_str!("ringan.js"))
            .with_on_page_load_handler(move |e, _url| {
                if matches!(e, PageLoadEvent::Finished) {
                    let _ = p1.send_event(Pesan::Termuat(i));
                }
            })
            .with_visible(false)
            .with_url(URL_GAME)
            .build_as_child(&self.window);
        match hasil {
            Ok(v) => self.akun[i].view = Some(v),
            Err(e) => {
                let _ = self.dash.evaluate_script(&format!("alert('Gagal membuka akun {i}: ' + {:?})", e.to_string()));
            }
        }
        self.tata_letak();
    }

    fn tutup(&mut self, i: usize) {
        self.akun[i].view = None;
        self.akun[i].info.clear();
        if self.dilihat == i as i32 {
            self.dilihat = 0;
        }
    }

    fn atur_kerja(&mut self, i: usize, k: &str) {
        // Nambang/mancing tidak bisa bersamaan dengan quest
        if !k.is_empty() && !self.akun[i].quest.is_empty() {
            self.atur_quest(i, "");
        }
        self.akun[i].kerja = k.to_string();
        self.js(i, &format!("lhBot.kerja('{k}')"));
    }

    fn atur_quest(&mut self, i: usize, mode: &str) {
        if !mode.is_empty() {
            self.atur_kerja(i, "");
        }
        self.akun[i].quest = mode.to_string();
        self.js(i, &format!("lhBot.quest('{mode}')"));
        // Quest dimatikan: AUTO ikut mati supaya karakter berhenti
        if mode.is_empty() {
            self.js(i, "lhBot.auto(false)");
        }
    }

    fn lakukan(&mut self, a: &str, i: usize) {
        match a {
            "menu" => self.lihat(0),
            "grid" => self.lihat(GRID),
            "tambah" => {
                if let Some(n) = (1..=MAKS).find(|&n| !self.akun[n].ada) {
                    self.akun[n].ada = true;
                }
            }
            "fps" => {
                self.fps = match self.fps { 10 => 20, 20 => 30, 30 => 0, _ => 10 };
                self.atur_fps();
            }
            "zoom" => {
                self.zoom = if self.zoom > 0.9 { 0.6 } else if self.zoom > 0.7 { 1.0 } else { 0.75 };
                for n in self.terbuka() {
                    if let Some(v) = &self.akun[n].view {
                        let _ = v.zoom(self.zoom);
                    }
                }
            }
            // Berlaku setelah aplikasi ditutup dan dibuka lagi
            "suara" => self.mute = !self.mute,
            "semuaOn" | "semuaOff" => {
                for n in self.terbuka() {
                    self.js(n, &format!("lhBot.auto({})", a == "semuaOn"));
                }
            }
            "hematSemua" | "bangunSemua" => {
                for n in self.terbuka() {
                    self.js(n, &format!("lhBot.hemat({})", a == "hematSemua"));
                }
            }
            "bquest" | "bkerja" => {
                let daftar = self.sasaran();
                let Some(&satu) = daftar.first() else { return };
                if a == "bquest" {
                    let baru = match self.akun[satu].quest.as_str() { "" => "main", "main" => "side", _ => "" };
                    for n in daftar {
                        self.atur_quest(n, baru);
                    }
                } else {
                    let baru = match self.akun[satu].kerja.as_str() { "" => "nambang", "nambang" => "mancing", _ => "" };
                    for n in daftar {
                        self.atur_kerja(n, baru);
                    }
                }
            }
            "jual" => {
                for n in self.sasaran() {
                    self.js(n, "lhBot.jual()");
                }
            }
            "jauh" | "dekat" => {
                // Sama seperti memutar roda mouse di game
                let arah = if a == "jauh" { 150 } else { -150 };
                for n in self.sasaran() {
                    if let Some(v) = &self.akun[n].view {
                        let _ = v.evaluate_script(&format!("document.querySelectorAll('canvas').forEach(c=>c.dispatchEvent(new WheelEvent('wheel',{{deltaY:{arah},bubbles:true,cancelable:true}})))"));
                    }
                }
            }
            "bmuat" => {
                for n in self.sasaran() {
                    if let Some(v) = &self.akun[n].view {
                        let _ = v.evaluate_script("location.reload()");
                    }
                }
            }
            _ if (1..=MAKS).contains(&i) => match a {
                "buka" => self.buka(i),
                "lihat" => self.lihat(i as i32),
                "tutup" => self.tutup(i),
                "hapus" => {
                    // Profil harus terbuka supaya datanya bisa dihapus
                    self.buka(i);
                    if let Some(v) = &self.akun[i].view {
                        let _ = v.clear_all_browsing_data();
                    }
                    self.tutup(i);
                    self.akun[i] = Akun::default();
                }
                "autoOn" | "autoOff" => self.js(i, &format!("lhBot.auto({})", a == "autoOn")),
                "hematOn" | "hematOff" => self.js(i, &format!("lhBot.hemat({})", a == "hematOn")),
                "main" | "side" => self.atur_quest(i, a),
                "stop" => self.atur_quest(i, ""),
                "muat" => {
                    if let Some(v) = &self.akun[i].view {
                        let _ = v.evaluate_script("location.reload()");
                    }
                }
                _ => {}
            },
            _ => {}
        }
        self.tata_letak();
        self.kirim_data();
        self.simpan();
    }

    // Halaman game selesai dimuat: pasang bot dan kembalikan keadaan akun
    fn pasang(&self, i: usize) {
        let Some(v) = &self.akun[i].view else { return };
        let _ = v.zoom(self.zoom);
        let _ = v.evaluate_script(&skrip_bot());
        self.js(i, &format!("lhBot.quest('{}')", self.akun[i].quest));
        self.js(i, &format!("lhBot.kerja('{}')", self.akun[i].kerja));
        self.atur_fps();
    }

    fn kirim_data(&self) {
        let daftar: Vec<String> = (1..=MAKS)
            .filter(|&i| self.akun[i].ada)
            .map(|i| {
                let a = &self.akun[i];
                let info = if a.info.is_empty() { "null" } else { &a.info };
                format!("{{\"id\":{i},\"buka\":{},\"quest\":\"{}\",\"info\":{info}}}", a.view.is_some(), a.quest)
            })
            .collect();
        let _ = self.dash.evaluate_script(&format!(
            "window.__data=JSON.stringify({{\"bisa\":true,\"fps\":{},\"zoom\":{},\"bisu\":{},\"akun\":[{}]}})",
            self.fps, self.zoom, self.mute, daftar.join(",")
        ));
        let satu = self.sasaran().first().copied().unwrap_or(0);
        let _ = self.bar.evaluate_script(&format!(
            "window.label && label('{}','{}')",
            self.akun[satu].quest, self.akun[satu].kerja
        ));
    }

    fn pantau(&self) {
        for i in self.terbuka() {
            if let Some(v) = &self.akun[i].view {
                let p = self.proxy.clone();
                let _ = v.evaluate_script_with_callback(
                    "window.lhBot && lhBot.info ? lhBot.info() : null",
                    move |r| {
                        let _ = p.send_event(Pesan::Info(i, r));
                    },
                );
            }
        }
        self.kirim_data();
    }

    fn simpan(&self) {
        let ada: Vec<String> = (1..=MAKS).filter(|&i| self.akun[i].ada).map(|i| i.to_string()).collect();
        let mut s = format!("fps={}\nzoom={}\nmute={}\nakun={}\n", self.fps, self.zoom, self.mute, ada.join(","));
        for i in 1..=MAKS {
            s += &format!("q{i}={}\nk{i}={}\n", self.akun[i].quest, self.akun[i].kerja);
        }
        let _ = fs::write(&self.file_cfg, s);
    }

    fn muat(&mut self) {
        let Ok(s) = fs::read_to_string(&self.file_cfg) else {
            self.akun[1].ada = true;
            self.akun[2].ada = true;
            return;
        };
        for (k, v) in s.lines().filter_map(|b| b.split_once('=')) {
            match k {
                "fps" => self.fps = v.parse().unwrap_or(20),
                "zoom" => self.zoom = v.parse().unwrap_or(0.6),
                "mute" => self.mute = v != "false",
                "akun" => {
                    for n in v.split(',').filter_map(|x| x.parse::<usize>().ok()) {
                        if (1..=MAKS).contains(&n) {
                            self.akun[n].ada = true;
                        }
                    }
                }
                _ => {
                    let n: usize = k.get(1..).and_then(|x| x.parse().ok()).unwrap_or(0);
                    if (1..=MAKS).contains(&n) {
                        if k.starts_with('q') { self.akun[n].quest = v.to_string(); }
                        if k.starts_with('k') { self.akun[n].kerja = v.to_string(); }
                    }
                }
            }
        }
    }
}

// "App" untuk dash.html (file yang sama dengan versi Android)
const JEMBATAN: &str = r#"
window.__data = '{"bisa":true,"fps":20,"zoom":0.6,"bisu":true,"akun":[]}';
window.App = { data: () => window.__data, aksi: (a, i) => window.ipc.postMessage(a + '|' + i) };
addEventListener('DOMContentLoaded', () => {
  const s = document.createElement('style');
  s.textContent = '.k:has(> [data-a="baterai"]) { display:none }';
  document.head.appendChild(s);
});
"#;

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let folder = PathBuf::from(std::env::var("LOCALAPPDATA").unwrap_or_else(|_| ".".into())).join("lh-multi-rust");
    fs::create_dir_all(&folder)?;
    let file_cfg = folder.join("config.txt");
    let senyap = !fs::read_to_string(&file_cfg).unwrap_or_default().contains("mute=false");
    let mut argumen = String::from("--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows --disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection");
    if senyap {
        argumen += " --mute-audio";
    }

    let event_loop = EventLoopBuilder::<Pesan>::with_user_event().build();
    let proxy = event_loop.create_proxy();
    let window = WindowBuilder::new()
        .with_title("LH Multi (Rust)")
        .with_inner_size(LogicalSize::new(1280.0, 760.0))
        .with_maximized(true)
        .build(&event_loop)?;
    let mut konteks = WebContext::new(Some(folder.join("webview")));

    let p = proxy.clone();
    let bar = WebViewBuilder::new_with_web_context(&mut konteks)
        .with_additional_browser_args(argumen.clone())
        .with_ipc_handler(move |r| {
            let _ = p.send_event(Pesan::Aksi(r.body().clone()));
        })
        .with_html(include_str!("bar.html"))
        .build_as_child(&window)?;
    let p = proxy.clone();
    let dash = WebViewBuilder::new_with_web_context(&mut konteks)
        .with_additional_browser_args(argumen.clone())
        .with_initialization_script(JEMBATAN)
        .with_ipc_handler(move |r| {
            let _ = p.send_event(Pesan::Aksi(r.body().clone()));
        })
        .with_html(include_str!("../../android/dash.html"))
        .build_as_child(&window)?;

    let mut app = App {
        window,
        konteks,
        proxy,
        bar,
        dash,
        akun: (0..=MAKS).map(|_| Akun::default()).collect(),
        dilihat: 0,
        fps: 20,
        zoom: 0.6,
        mute: true,
        argumen,
        file_cfg,
    };
    app.muat();
    for i in 1..=MAKS {
        if app.akun[i].ada {
            app.buka(i);
        }
    }
    app.tata_letak();

    let mut berikut = Instant::now() + Duration::from_secs(2);
    event_loop.run(move |event, _, control_flow| {
        match event {
            Event::UserEvent(Pesan::Aksi(s)) => {
                let (a, i) = s.split_once('|').unwrap_or((s.as_str(), "0"));
                app.lakukan(a, i.parse().unwrap_or(0));
            }
            Event::UserEvent(Pesan::Termuat(i)) => app.pasang(i),
            Event::UserEvent(Pesan::Info(i, r)) => {
                if app.akun[i].view.is_some() {
                    app.akun[i].info = if r == "null" { String::new() } else { r };
                }
            }
            Event::WindowEvent { event: WindowEvent::Resized(_), .. } => app.tata_letak(),
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } => {
                app.simpan();
                *control_flow = ControlFlow::Exit;
                return;
            }
            _ => {}
        }
        if Instant::now() >= berikut {
            app.pantau();
            berikut = Instant::now() + Duration::from_secs(2);
        }
        *control_flow = ControlFlow::WaitUntil(berikut);
    });
}
