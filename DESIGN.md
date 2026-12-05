# DESIGN.md — Cevee

Design direction derived from the installed Pillow Light design system and the product's
existing A4/ATS renderer. Source of truth: `src/index.css`, `tailwind.config.js`,
`src/components/ui/*`, and the feature components.

## What it is

Cevee is an ATS resume builder. The user writes a resume in a structured editor, the
canvas renders an exact A4 sheet, and export is a print/PDF of that same sheet. Storage
is Supabase (cloud) or localStorage (local).

## Identity

The product's artifact is a document. The interface stays quiet so the A4 sheet is the
loudest thing on screen.

- Brand mark: a document glyph in cobalt next to the "Cevee" wordmark (`FileText`).
- Favicon: the same document glyph, cobalt `#1E66FF`, in `index.html`.
- The brand is light-only. There is no dark theme; the only dark surface is the
  full-screen PDF preview chrome, which is intentionally inverted so the white page reads
  as the subject.

## Personality

Calm, plain-spoken, tool-like. It behaves like a workshop, not a pitch.

## Palette

- **Primary accent:** cobalt `#1E66FF`, foreground white. Used only for the primary
  action, active/selected state, and live/sync status. Not for decorative icons, metadata,
  or every button.
- **Neutral core:** background `#FFFFFF`, page wash `#F4F5F7`, foreground `#0F172A`,
  secondary text `#5B6573`, border `#E5E7EB`, input border `#E5E7EB`. Light accent wash `#EEF2FF` for selected
  surfaces.
- **Semantic (state only, never decoration):** destructive `#E11D48`; amber for warning
  and cloud-sync failure. Success states use a green that is distinct from the cobalt
  primary.
- No gradients, radial orbs, colored glows, or decorative background textures.
- Use semantic tokens (`bg-background`, `bg-muted`, `bg-card`, `border-border`,
  `text-muted-foreground`, `bg-primary`, `text-primary-foreground`, `bg-accent`) in
  product chrome. Hardcoded palette values are reserved for the A4 document, the dark
  preview chrome, and semantic alert colors.

## Typography

- **Inter** (Google Fonts, 400/500/600/700), also used by the printed canvas. Neutral and
  legible at the small control sizes this UI uses.
- Scale: controls 12px (`text-xs`), body 14px (`text-sm`), page titles 24-30px,
  section anchors 18-20px. Bold is reserved for the page title, section anchors, and active
  values.
- Labels and buttons are sentence case. No uppercase micro-labels and no added
  `tracking-wider`; only the A4 resume headings keep their own typographic treatment.
- Numbers in metric or status positions use `tabular-nums`.

## Shape and depth

- Design-system radius: `--radius: 0.875rem` (14px). Buttons and inputs share it; cards
  use `rounded-2xl`; badges are pills. Do not mix `rounded-md` chrome with pill buttons.
- Nested surfaces follow inner radius = outer radius - gap.
- Shadow is an elevation marker, not a default: the Pillow primary/secondary inset shadows
  on buttons, `shadow-sm` on interactive chrome, `shadow-lg` on floating layers. Flat
  surfaces stay flat.
- The editor A4 sheet keeps its document corner treatment and print shadow removal.

## Motion

- Feedback only: 150ms `ease-out`, named properties (never `transition-all`).
- Press feedback `enabled:active:scale-[0.96]` and hover scale are gated with
  `motion-safe:`.
- No endless decorative loops. Spinners are functional loading indicators.
- The installed `src/lib/motion.ts` tokens are the shared source for springs and
  transitions.

## Iconography

- `@tabler/icons-react` (Tabler Icons) for feature code and UI components; `src/components/icons/` (tabler)
  aligns with the locked design-system family. Functional glyphs only (Plus, Copy, Trash, Pencil, Eye,
  Download, Cloud, Loader, FileText).
- Icons name a real action or state; they are never decoration. Icon-only buttons require
  an accessible name plus a hit-area guard (see Conventions).

## Dial

> Dial: ENERGY 1 / RHYTHM 1 / MOTION 1

Reason: a document tool for focused editing. Calm surface, uniform rhythm, motion for
feedback only.

## Rules for this product

- The A4 sheet is the focal point on any editing screen. Editor chrome may use the design
  system; the A4 renderer does not.
- `src/layouts/*`, `src/components/sections/*` print markup, `PaginatedResumeView`, and the
  7.75pt A4 typography are a print contract. Do not apply Pillow surfaces, radii, or colors
  to them. Editor-only controls inside the canvas stay `no-print`.
- One primary action per screen. The dashboard's primary is "Create resume"; the editor's
  primary is "Download PDF".
- Accent color is not a status system. Pair every status color with text or an icon.
- No badge that only restates the product name, the page title, or the headline.
- Every visible text fragment has one job: context, outcome, next action, real doubt, or
  legal/security. Delete filler and provenance copy.
- Every icon and interactive element names a real action or state. Every input has a
  visible or programmatic label.
- A4 output must stay identical: verify print pagination after any chrome change.

## Conventions (set during the Phase 4 audit)

- The installed Pillow kit is the **radix flavor**, pinned to the official registry
  (`better-design.com/registry/pillow-light/{name}.json`). Only the 11 components actually
  imported live in `src/components/ui/`; the rest are not vendored.
- Touch/hit areas never rely on measure-blind pseudo sizing: any icon-only control under
  44px gets an `after:absolute after:-inset-{n} after:content-['']` overlay (title button,
  preview, more-actions, account menu `size-11`). Guard depth is 8px (`-inset-2`); click
  probes outside that band only verify via a real dispatched click, not by guard math.
- Text inputs are never given pseudo guards: an `after:` overlay on an input breaks
  caret interaction, so inputs get real height instead — the toolbar search is `h-11`.
- Adjacent control pairs (e.g. grid/list view toggle) use a vertical-only guard
  `after:absolute after:-inset-y-2 after:-inset-x-0.5 after:content-['']` so one
  control's hit area does not overlap the neighbor's, horizontal gaps stay usable, and
  the vertical seam is forgiving.
- Hover styles on feedback-aggressive states are gated `[@media(hover:hover)]:hover:...`
  so touch devices don't stick-and-hold them.
- The page's primary action (dashboard "Create resume") lives in the **title row**, right
  of the page heading — the sticky top bar carries only the logo, the centered workspace
  switcher, and the account menu. The title-row CTA can scroll beneath the top bar; that is safe because of the closed
  popper-wrapper rule below (2026-10-20: the CTA was briefly moved into the top bar to
  dodge a click bug that turned out to be the closed dropdown portal, not the position).
- Pillow shadows always use the arbitrary-property form `[box-shadow:var(--shadow-pillow-*)]`,
  never `shadow-[var(...)]`: Tailwind v3 parses the latter as a `--tw-shadow-color` override,
  which yields `box-shadow: none` (found in the Phase 5 rendered audit, 2026-10-20). The
  config-based `shadow-pillow-*` utilities in `tailwind.config.js` are the safe alternative
  for feature code.
- `src/components/ui/dropdown-menu.tsx` mounts the portal only while open (`isOpen`), eliminating parked closed `DismissableLayer` stacks so `Escape` and outside-clicks work across multi-card boards, coordinates an active-menu registry so opening one card's menu closes any other open menu, checks own-trigger containment (`triggerRef.current.contains(target)`) in `guardPointerDownOutside`, and closes on window or container scroll outside the menu.

## Profile & Account Dropdown (2026-10-21)

- Modifikasi modal popup dropdown avatar profil mengadopsi token **Pillow Light**:
  - Container: `rounded-[1.75rem]` dengan padding `p-5`, border `border-border/80`, background `bg-card`, dan shadow elevated 3D (`shadow-[0_12px_40px_-8px_rgba(15,23,42,0.12),0_4px_16px_-2px_rgba(15,23,42,0.06)]`).
  - Header profil: `Avatar` ukuran `size-14` dengan border ring, nama pengguna (`font-bold text-foreground text-base`), pill status badge (`Beta Tester` dengan ikon `User` dalam container `bg-[#F3E8FF] text-[#7E22CE] rounded-full`), dan email pengguna (`text-xs text-muted-foreground`).
  - Baris bahasa: Label "Language", bendera UK (`UKFlag` SVG circle) dalam pill container aktif (`bg-secondary/80 border-border shadow-2xs`), serta bendera Indonesia (`IndonesiaFlag` SVG circle) dalam status disabled/coming soon (`opacity-35 cursor-not-allowed`).
  - Aksi keluar: `DropdownMenuItem` dengan ikon `LogOut` dalam rounded box merah (`size-10 rounded-2xl bg-destructive/10 text-destructive`) dan label "Exit guest mode" / "Log out".
  - Standarisasi copy: Seluruh teks menggunakan bahasa Inggris konsisten (`Guest`, `User`, `Language`, `Exit guest mode`, `Log out`).

- Navbar Floating Rounded Pill: Header dashboard diubah menjadi bilah navigasi floating kapsul (`rounded-full`) dengan efek kaca `bg-background/90 backdrop-blur-md`, border `border-border/80`, dan shadow elevasi halus (`shadow-[0_4px_24px_-4px_rgba(15,23,42,0.08)]`). Kontainer terangkat di atas halaman (`sticky top-0 pt-3 sm:pt-4 px-3 sm:px-6`).
- Account Trigger Pill: Tombol pembuka profil pada navbar mengadopsi format pill horizontal (`rounded-full h-11 px-1 sm:pr-3`) yang menampilkan foto avatar, nama dan email pengguna secara vertikal (pada breakpoint `sm:` ke atas), serta ikon chevron down panah penunjuk dropdown.

## Resume Import UX & Copy Writing (2026-10-22)

- Standarisasi UX Writing pada modal import resume (`LayoutSelectModal` & `geminiParser`):
  - Mengabstraksi nama vendor teknis (tidak menampilkan "Gemini", nomor model, atau status code mentah ke antarmuka pengguna).
  - Teks progres dibuat alami dan bertahap:
    - Langkah 1: `1/3: Reading PDF document...` (indikator pill: `1. Read file`)
    - Langkah 2: `2/3: Structuring your experience and skills...` (indikator pill: `2. Structure content`)
    - Langkah 3: `3/3: Applying resume template...` (indikator pill: `3. Format layout`)
  - Penanganan error mengadopsi prinsip *better-writing*:
    - Nada tenang (*calm*), tanpa tanda seru (*no exclamation marks*), tanpa menyalahkan pengguna (*no blame*).
    - Judul banner error: `Unable to import resume`.
    - Pesan error dipetakan ke instruksi solusi nyata:
      - Quota/traffic tinggi: *"The resume analyzer is receiving high traffic right now. Wait a moment and try again, or continue by choosing a blank template."*
      - Timeout/durasi lambat: *"Document analysis took longer than expected. Try uploading a simpler PDF or fill in your details manually."*
      - Layanan sibuk/down: *"The resume analysis service is temporarily busy. Please wait a few moments and try again."*
      - PDF tidak terbaca/gambar hasil scan: *"Could not find readable text in this PDF. Ensure your file has selectable text rather than a scanned image, or enter your details manually."*

## Education Section "Currently Enrolled" Pattern (2026-10-22)

- Menyelaraskan form editor `EducationSection` dengan pola `ExperienceSection`:
  - Kontrol: Checkbox `[ ] I currently study here` (`h-3.5 w-3.5 rounded border-input text-primary focus:ring-primary/30`) dengan label klik (`text-xs text-foreground select-none cursor-pointer`).
  - Penempatan: Berada tepat di antara baris Gelar/GPA dan baris Institusi/Tanggal, memberikan pemisahan visual yang jelas dan konteks langsung sebelum tanggal diisi.
  - Interaktivitas & State:
    - Saat dicentang: Picker tanggal kelulusan/selesai (`End date or graduation`) terkunci (`disabled`), menampilkan label "Present", dan indikator wajib merah (`*`) disembunyikan.
    - Periode terkomputasi otomatis: Format `[Start Date] - Present` atau `Present`.
    - Saat tidak dicentang: Picker tanggal selesai kembali aktif untuk memilih bulan/tahun kelulusan spesifik.
  - Sort reverse-chronological: Utilitas `sortByPeriodDesc` memetakan `current: true` sebagai tanggal teratas (`HUGE` timestamp), memastikan pendidikan yang sedang ditempuh selalu berada di urutan teratas resume secara konsisten.

## Education Section Document Link, Related Coursework & Final Thesis Pattern (2026-10-25)

- **Form Editor `EducationSection`:**
  - **Baris Document Link (Grid 2 Kolom):**
    - Input `Document link`: Kolom URL untuk tautan transkrip nilai, ijazah, atau sertifikat kelulusan (Google Drive, cloud credential, atau portal kampus).
    - Input `Link label`: Kolom teks label opsional (misal: "Transcripts"). Jika dikosongkan, di layout hanya akan menampilkan ikon eksternal `ExternalLink` di samping nama gelar tanpa simbol pemisah bullet.
  - **Baris Related Coursework:**
    - Input `Related coursework`: Kolom teks untuk mendaftar mata kuliah yang relevan dengan target posisi (misal: "Data Structures, Algorithms, Software Engineering, Database Systems").
  - **Baris Final Thesis (Grid 2 Kolom):**
    - Input `Final thesis`: Kolom teks untuk judul skripsi atau tugas akhir (misal: "Design and Implementation of Distributed Systems").
    - Input `Thesis link`: Kolom URL untuk tautan naskah skripsi, publikasi ilmiah, repositori kode, atau Google Drive dokumen skripsi.
- **Visual Rendering di Seluruh Layout:**
  - **Baris Gelar / Degree (Line 1):**
    - Tautan diletakkan di samping nama gelar dengan ikon `ExternalLink` berukuran proporsional (`10px` / `10.72pt`).
    - Jika ada label kustom: `Gelar • [Label ↗]`
    - Jika tanpa label: `Gelar [↗]`
    - Menggunakan atribut `target="_blank" rel="noreferrer"` serta `e.stopPropagation()` pada kanvas editor agar klik langsung membuka tautan tanpa memicu edit mode.
  - **Baris Institusi (Line 2):**
    - Bersih menampilkan nama institusi dan GPA/IPK dengan awalan label `GPA: ` tebal (`font-bold text-slate-900`) di seluruh layout (V1, Modern Photo, V2) dan kanvas editor.
  - **Baris Related Coursework (Line 3):**
    - Ditampilkan sebelum deskripsi umum dengan label tebal dan perataan rata kanan-kiri (*justify*): `<div className="text-justify"><span className="font-bold">Related Coursework: </span>[Daftar Mata Kuliah]</div>`.
  - **Baris Final Thesis (Line 4):**
    - Ditampilkan jika `thesisTitle` terisi, sebelum deskripsi umum dengan label tebal dan perataan rata kanan-kiri (*justify*).
    - Judul langsung meng-embed tautan `thesisUrl` sebagai hyperlink murni tanpa ikon tambahan (`<a href={item.thesisUrl} ... className="underline">{item.thesisTitle}</a>`). Jika URL kosong, judul ditampilkan sebagai teks biasa.
    - Tipografi & Presisi Indentasi Layout 3 (ATS V2): Seluruh baris turunan pendidikan (Related Coursework, Final Thesis, dan deskripsi/catatan) diberi kelas `.ref-edu-para` (`padding-left: 4.8039pt !important;`) sehingga terindentasi presisi 1:1 sejajar dengan baris Degree dan Institution (`.ref-row`). Calibrated ATS font size `7.75pt` (V1 & Modern-Photo) / `8.41pt` (V2), line-height `1.48` / `12.61pt`.

## Resume Creation Modal: OnboardingStepper & TaskSteps (2026-10-22)

- Redesain modal pembuatan resume (`LayoutSelectModal`) dengan adopsi komponen resmi **Pillow Light**:
  - **`OnboardingStepper` (`ix-onboarding-stepper` / `ix-onboarding-stepper-segments`):**
    - Diposisikan di header modal sebagai indikator progres utama alur 2-step: `1. Choose layout` dan `2. Content source`.
    - Menggunakan progress style `segments` dengan animasi pegas `scaleX` halus, ring highlight pada langkah aktif (`ring-2 ring-primary/30`), serta teks status langkah `Step X of 2` yang bersih (tanpa persentase berlebih di kanan atas).
    - Mengeliminasi bilah progress bar edge-to-edge kaku dan pill buttons yang saling tumpang tindih sebelumnya.
  - **`TaskSteps` (`ix-task-steps`):**
    - Menggantikan progress bar statis pada proses ekstraksi resume AI dari dokumen PDF.
    - Transformasi in-place: saat proses scanning berjalan, dropzone dan file card bertransisi langsung di tempat (*in-place morph*) menjadi kartu progress `TaskSteps`, mempertahankan posisi tombol footer tanpa pergeseran layout mendadak.
    - Memetakan 3 tahapan ekstraksi berurutan: `Extracting PDF document text` -> `Structuring experience and skills with AI` -> `Formatting layout and readying editor`.
    - Visual state interaktif:
      - Tahap aktif: Ikon arc berputar (`Arc spin`) dengan efek teks gradien berkilau (`shimmer gradient text animation`).
      - Tahap selesai: Lencana sukses hijau dengan ikon centang halus (`Tick`).
      - Tahap pending: Dot abu-abu netral terpadu.
      - Tahap gagal: Lencana merah dengan ikon silang (`Cross`) dan pesan error kontekstual.
  - **Zero-Scroll Step 2:**
    - Banner layout terpilih disederhanakan menjadi bilah ringkas 48px (`p-3 bg-muted/40 rounded-xl`) dengan thumbnail mikro A4, nama layout, badge, dan tombol `Change`, menghemat >100px tinggi vertikal.

## Password Strength Component on Registration (2026-10-22)

- Integrasi komponen `PasswordStrength` (`ix-password-strength`) dari katalog **Pillow Light** pada form Sign up (`AuthPage`):
  - Visual Meter: 4 bilah segmen proporsional dengan pewarnaan semantik (`danger` destructive merah, `caution` amber-500, `safe` emerald-500).
  - Indikator Guessability: Mendeteksi pola umum (`password`, `qwerty`, berulang, atau urutan karakter) dan menampilkan lencana peringatan *"Commonly guessed"*.
  - Rule Checklist: Grid 2 kolom responsif berisi 4 kriteria keamanan (minimal 8 karakter, huruf besar & kecil, angka, karakter khusus). Tiap butir dilengkapi ikon centang mikro animasi `scale` dan warna teks transisi dinamis.
  - Aksesibilitas: Pengumuman pembaca layar debounced melalui tag tersembunyi `aria-live="polite"` dan role `meter`.

## Magnetic Drop Zone (2026-10-22)

- Dropzone dokumen PDF pada modal pembuatan resume (`LayoutSelectModal`) mengadopsi komponen `MagneticDropZone` (`src/components/ui/magnetic-drop-zone.tsx`) dengan desain spesifik:
  - Bentuk Kartu: Kontainer persegi lapang (`py-10 px-6 sm:py-12 sm:px-8 rounded-[1.75rem] border-[1.5px] border-dashed border-border/90 bg-card hover:border-primary/50 hover:bg-primary/[0.02]`).
  - Puck Magnetik Sentral: Squircle mengambang (`size-14 sm:size-16 rounded-2xl bg-primary/10 text-primary border border-primary/20 shadow-xs`) memuat ikon fungsi dokumen Cevee `FileUp` (`size-7 text-primary`).
  - Fisika Pegas: Menggunakan token pegas `stiffness: 350, damping: 25, mass: 0.5` dari `motion/react`. Ikon sentral ditarik secara dinamis mengikuti koordinat kursor pointer saat drag-and-drop (`clamp max 18px`).
  - Tipografi Sesuai Fungsi:
    - Judul tebal: *"Drop your PDF resume here"* (`text-sm sm:text-base font-bold text-foreground tracking-tight mb-1`).
    - Subjudul: *"or choose from your device · PDF up to 15 MB"* (`text-xs sm:text-[13px] text-muted-foreground font-normal`).
  - Efek Hover & Drag: Saat file diarahkan ke area drop, kontainer membesar lembut (`scale 1.012`), border menyala aksen primer (`border-primary bg-primary/[0.04] ring-2 ring-primary/25 ring-offset-2 ring-offset-card`), dan puck beralih ke warna solid brand Cevee (`bg-primary text-primary-foreground shadow-[0_8px_24px_-4px_rgba(30,102,255,0.35)]`).
  - Aksesibilitas: Mendukung navigasi keyboard (`Enter`/`Space`), pembaca layar, dan pematian otomatis efek magnetik pada preferensi `prefers-reduced-motion`.

## Dashboard Empty State: Icon Stack Component (2026-10-23)

- Redesain tampilan kosong dashboard saat belum ada resume (`ResumeEmptyState.tsx` di `ResumeDashboard.tsx`):
  - **Komposisi "Icon Stack":**
    - Desain visual bertumpuk (*layered icon stack*) dengan kedalaman 3 dimensi lembut mengikuti token **Pillow Light**:
      - Kartu belakang kiri: Sudut kemiringan `-12°` (`-rotate-12 -translate-x-8 -translate-y-1`), border `border-border/80`, background `bg-card/90`, memuat ikon `Layers` dan skematik baris dokumen miniatur.
      - Kartu belakang kanan: Sudut kemiringan `+12°` (`rotate-12 translate-x-8 -translate-y-1`), memuat ikon `FileCheck` dan baris konten terpadu.
      - Kartu depan (Centerpiece Hero): Kartu tegak elevasi tinggi (`shadow-md shadow-primary/5 ring-4 ring-primary/5 border-2 border-primary/25 bg-card`), memuat ikon `FileText` ukuran `size-6`, garis resume aksen primer, lencana sparkle amber di sudut kiri atas, serta tombol badge plus di sudut kanan bawah (`ring-2 ring-background`).
      - Efek hover interaktif: Sudut rotasi dan pergeseran kartu bertransisi dinamis (`group-hover:-rotate-16`, `group-hover:rotate-16`, `group-hover:scale-105`) dengan latar belakang glow radial lembut (`bg-primary/10 blur-3xl`).
  - **UX Writing Bersih & Fokus (Anti-Slop):**
    - Judul: `Create your first resume` (Sentence case, mengarahkan tindakan ke depan daripada mengulang ketiadaan data *"No resumes yet"*).
    - Deskripsi: `Choose an ATS-friendly layout, import an existing PDF, or start with a clean template.` (Konkret, tanpa kata pengisi, menjelaskan opsi yang akan didapat).
    - Tombol Aksi Utama: `Create resume` dengan ikon `Plus`, shadow `shadow-pillow-primary`.
    - Eliminasi AI Slop: Seluruh butir teks centang pajangan dihilangkan agar layout tidak redundan dan fokus 100% pada call-to-action utama tanpa artefak dot separator yang berantakan saat wrap.

## Per-Resume Language Switcher Pattern (2026-11-25)

- Pemisahan tegas antara **bahasa aplikasi web** (tetap English US) dan **bahasa dokumen resume** (`en` / `id` per `ResumeDocument`):
  - **Editor Navbar (`Navbar.tsx`):**
    - Trigger menggunakan `Button` `variant="secondary"` `size="sm"` (`h-8 gap-1.5 px-2 sm:px-2.5 text-xs font-medium`) dengan ikon fungsional `IconLanguage`, kode aktif (`EN` / `ID`), panah `ChevronDown`, tooltip verba `"Change resume language"`, serta hit-area guard vertikal (`after:absolute after:-inset-y-1.5 after:-inset-x-0.5`).
    - UX Writing dropdown disederhanakan agar ramah pengguna dan bebas repetisi teknis: satu kalimat penjelas yang langsung menjawab keraguan utama pengguna (*"Updates section titles and dates without changing what you wrote."*) diikuti dua item satu baris bersih (`English` · `EN`, `Bahasa Indonesia` · `ID`).
    - Penataan tiga zona navbar (`Left`, `Center`, `Right`) menggunakan `justify-between` dengan `shrink-0` pada sisi kiri dan kanan serta `min-w-0` pada pemilih judul di tengah agar tombol tidak pernah bertabrakan di atas lebar kanvas `210mm` maupun layar mobile `320px-390px`.
    - Tetap menjaga satu CTA primer (`Download PDF`) per layar.
  - **Modal Pembuatan Resume (`LayoutSelectModal.tsx` Step 2):**
    - Pemilih `Resume language` ditempatkan dalam grid 2 kolom (`sm:grid-cols-[minmax(0,1fr)_16rem]`) sejajar horizontal dengan input `Resume title` (`flex h-4 items-center` pada kedua baris label sehingga koordinat Y kontrol input identik presisi).
    - Menggunakan segmented radio group 2 opsi (`English` | `Bahasa Indonesia`) di dalam permukaan `rounded-[0.875rem] border border-border bg-muted/60 p-0.5` dengan pil aktif `rounded-[0.75rem] bg-card shadow-2xs` dan helper text natural (*"Used for section titles and dates on your resume."*), menjaga Step 2 bebas scroll vertikal berlebih.
  - **Dashboard Metadata (`ResumeDashboard.tsx`):**
    - Menampilkan lencana `Badge variant="outline"` (`EN` / `ID`) berdampingan dengan lencana layout pada kartu resume sehingga pengguna dapat langsung mengenali versi bahasa tiap CV.

## MCP, Privacy Copy & Local Cache (2026-11-26)

- **PDF import disclosure (`LayoutSelectModal.tsx`):** di bawah deskripsi kartu *Scan & import from PDF*, tambahkan satu baris `text-[10px] text-muted-foreground/80`:
  *"Only the extracted text is sent to Google Gemini. The PDF file stays in your browser."*
  Kalimat ini menjelaskan alur data sebelum user memilih file, tanpa menambah kartu atau CTA baru.
- **Local cache policy:** pengguna login tidak lagi menyimpan seluruh library resume di `localStorage`. Hanya draft aktif yang belum tersimpan yang dipersist, lalu dihapus setelah save Supabase berhasil. Guest mode tetap memakai `localStorage` karena tidak ada akun untuk sinkronisasi.
- **Conflict dialog** tetap menjadi satu-satunya interupsi untuk perubahan bersamaan; draft yang dipulihkan dengan versi sama digabung otomatis tanpa dialog.

## MCP OAuth Consent & Connect Pages (2026-11-26)

- **`/oauth/consent` (`OAuthConsentPage`):**
  - Full-screen `bg-muted` layout, max width `max-w-lg`, `Card` with `border-border` and `shadow-pillow-secondary`.
  - Header memakai logo Cevee + label `Authorization request`; ikon utama `ShieldCheck` di tile `bg-primary/10 text-primary`.
  - Ringkasan client memakai panel `rounded-xl border border-border bg-muted/40` dengan tiga baris: Client, Redirect URI (mono, break-all), Requested access (Badge outline per scope).
  - Satu paragraf jujur: approve memberi akses baca dan edit ke seluruh resume; bisa dicabut dari akun Supabase.
  - Aksi: `Deny` (outline) dan `Approve access` (primary). Tidak ada CTA lain.
  - Jika belum login, render `AuthPage` tanpa tombol guest; setelah sign-in, detail authorization dimuat ulang.
- **`/connect-ai` (`ConnectAiPage`):**
  - Halaman publik `bg-muted` dengan `max-w-3xl`, header logo + judul + badge `OAuth 2.1`, `Streamable HTTP`, `Supabase RLS`, serta tautan “Create a Cevee account” untuk pengunjung baru.
  - Kartu “Invite a friend” berisi pesan siap-kirim (langkah daftar, buka `/connect-ai`, tempel endpoint, setujui consent) dengan tombol copy.
  - Kartu Server URL dengan tombol copy; kartu langkah Claude.ai/ChatGPT; kartu snippet Cursor/OpenCode dengan `CodeBlock` + copy.
  - Kartu “Other MCP clients” berisi `npx -y mcp-remote <endpoint>` untuk client stdio-only.
  - Kartu “Revoke access”: panduan mencabut koneksi dari AI client; tautan dashboard Supabase hanya untuk owner, bukan tombol publik.
  - Kartu keamanan memakai ikon `ShieldCheck` di tile `bg-emerald-50 text-emerald-600`, menjelaskan tidak ada service role dan RLS.
  - Footer kembali ke Cevee + tautan Privacy/Terms; tidak ada CTA menuju login karena halaman ini informasional.
- **`/privacy` (`PrivacyPage`) dan `/terms` (`TermsPage`):**
  - Halaman publik `bg-muted`, `max-w-3xl`, satu `Card` dengan `border-border` dan `shadow-pillow-secondary`.
  - Judul + “Last updated” + section bernomor untuk terms; section tematik untuk privacy.
  - Footer: kembali ke Cevee, tautan silang Privacy/Terms dan Connect AI.
  - Copy menjelaskan penyimpanan Supabase, RLS, MCP OAuth tanpa service role, pengiriman teks ke Gemini, local draft, dan cara mencabut akses.
- **Dashboard:** item `Connect AI` di dropdown profil (ikon `Plug`, tile `bg-primary/10 text-primary`); tombol standalone di header dihapus agar header tetap fokus pada `Create resume`.

## Job Tracker Workspace & Local JD Match (2026-11-26)

- **Workspace Switcher (Floating Top Header):**
  - Built on the Pillow Light **`SegmentedControl`** (`src/components/ui/ix-segmented-control.tsx`, from the Better Design registry): an animated ink thumb slides between `Resumes` (`FileText`) and `Job tracker` (`Briefcase`), with a radiogroup + roving-tabindex keyboard model (arrows, Home/End).
  - The control is absolutely centered between the Cevee brand and the account cluster with **no track or container**: `tone="bare"` renders only the option buttons with an 8px `gap-2` between them. The active option is a DS primary capsule (`bg-primary text-primary-foreground`), the hovered inactive option is a DS accent capsule (`bg-accent text-accent-foreground`), and inactive labels use `text-muted-foreground`. This keeps every surface on Pillow Light semantic tokens while matching the reference's filled-active/soft-hover relationship.
  - Icons are restored from the previous switcher (`FileText` / `Briefcase`, visible from 400px) and the labels stay text-led. Visible counts are not shown in the control; the workspace count remains in the page title and in each radio's accessible name (`Resumes, 1 resume`, `Job tracker, 0 applications`); the full `Job tracker` label shows from 360px and the short `Jobs` label only below 360px.
  - Active state is URL-addressable (`?workspace=jobs`, `localStorage` fallback, `pushState`/`popstate`), resets scroll to top, focuses the workspace heading, and announces the new workspace through a polite live region.
  - The visible segment is 32px tall; a vertical pseudo guard (`after:-inset-y-2`) gives a 48px pointer target, and there is no horizontal guard, so adjacent option hit areas never overlap. Without a container, the active and hover capsules are the only surfaces; no nested track border is needed.
  - Header responsive ladder: guest sign-in lives in the account menu as `Sign in to save your work`; account name/email appears from `md`; the switcher keeps at least 16px of air on both sides at 320/390/640/768/1024/1440.
- **Primary Action & Title Row:**
  - When the `Job tracker` workspace has active applications, the title row carries the single primary CTA `"Add application"` (`Button variant="default"`), matching `"Create resume"` on the Resumes workspace.
  - **Add / Edit application:** Use the shared Pillow Light dialog, with a left-aligned title, a single scrollable form body, and a fixed action row inside the dialog. Use 24px horizontal padding on desktop, 16px on mobile, 16px gaps between fields, and 24px gaps between groups. The form uses two equal columns at `sm` and up, and one column below it, in the same order as keyboard focus. Controls have 44px touch targets, a contrast-strengthened input border and an explicit focus outline. The footer reads `Cancel` then `Add application` (or `Save changes`) in both layouts; the primary button uses solid cobalt for text contrast.
  - **Application form hierarchy:** `Company` and `Role title` come first, then `Status` and `Applied date`. `In progress` reveals the optional selection step and interview or test date. `Optional details` starts collapsed for new applications and opens for edits. Its groups are job details (link before auto-detected platform, and location with the wage reference), resume and job description, and notes. A dirty form prompts before closing through `Cancel`, the close button, or `Escape`; `Keep editing` restores focus to the form, and closing returns focus to the opener or the workspace heading.
  - **Field indicators:** Dropdown and disclosure chevrons and calendar icons are 16px and vertically centered, with a 14px inset at the trailing edge. Keep 12px of leading text padding and reserve 44px at the trailing edge so long values do not touch the indicator. Dropdowns and date pickers retain native interactions. In forced colors, both use native indicators; date inputs also use their native indicator where calendar-indicator styling is unavailable.
  - When the workspace is empty, the title-row CTA is hidden and the in-content empty-state CTA becomes the only primary action.
- **Semantic Stage Badges (Icon + Text):**
  - Every pipeline stage pairs a functional Tabler icon with a sentence-case label:
    - `Applied` (`Send`, neutral secondary pill)
    - `On progress` (`Clock`, cobalt accent pill) — holds 6 granular sub-stages selectable in 1 click directly on each card or list row: `HR interview` (`UserCheck`), `Assessment test` (`ClipboardCheck`), `Technical test` (`Code`), `User interview` (`Users`), `Preparing interview` (`Notebook`), `Interview finished` (`Checks`)
    - `Offering` (`CircleCheck`, emerald pill)
    - `Rejected` (`CircleX`, rose pill)
    - `Archived` (`Archive`, muted pill — isolated in a dedicated Archived menu outside the Kanban board)
- **Kanban Board, List View, Employment Type & Dedicated Archived Menu:**
  - Pipeline summary (`JobTrackerStats.tsx` + `StudioDonutChart.tsx`) uses a balanced 2-card Bento row (`lg:grid-cols-[288px_minmax(0,1fr)]`):
    - **Left card (`Applications by stage`):** Compact card with a clean header (`Applications by stage`), 4 clickable stage filter rows with solid status bullets (`Applied` `#7C3AED`, `On progress` `#1E66FF`, `Offering` `#00C896`, `Rejected` `#FF4D6D` in `tabular-nums`) that cross-filter both the board and heatmap, `StudioDonutChart` (HiDPI `<canvas>` pixelated dot-matrix mosaic donut with subtle per-slice angular + radial color gradients, non-truncating center label, pointer hit-testing, and hover/active highlight), and a simple 1-line guidance footer (`Select a stage to filter` / `Stage: ...` + `Clear filter`).
     - **Right card (`Application history`):** The Jan 1 to Dec 31 heatmap uses 52 to 53 columns, a weekday axis and four cobalt intensity levels plus an empty level. The 1-line header aligns with the left card and reports the annual count after the stage filter (omitting the year when the active year chip already shows it). The footer keeps the `Less` / `More` legend on the right and uses the left status slot for `Includes archived applications` while idle, switching to the daily count on hover, focus or selection, with a clickable `{N} archived` action (`text-primary hover:underline`) that opens the `Archived applications` view directly when nonzero (for example, `3 applications · 1 archived`). The workspace header labels its count as active applications. If every application is archived, the heatmap takes the full row and the active-list empty state offers `View archive` and `Add application`.
    - **Period picker:** The compact Pillow Light trigger (`h-8 px-1.5`) reads `Pick date` until a filter is applied, then displays the selected year or date with a separate `×` action. Choosing a year applies it immediately to the heatmap and application results. Month navigation stays inside the popover. `Today` and heatmap cells select a single day. `Clear` and `×` remove the period filter without resetting the displayed heatmap year. Month and year menus use buttons and close first on Escape.
  - Board renders 4 active columns (`Applied`, `On progress`, `Offering`, `Rejected`) in `md:grid-cols-2 xl:grid-cols-4` with compact card anatomy (role/company, interactive sub-stage pill for `On progress`, employment type + work mode + location chips, single-line linked resume + match score, and `Intl.DateTimeFormat` applied date + stage mover).
  - `JobFormDialog` uses 1-click selectable chips for `Employment type` (`Full-time`, `Internship`, `Contract`, `Part-time`, `Freelance`, `Other`), conditional sub-stage chips when `Stage = On progress`, and inline `aria-invalid` / `aria-describedby` field validation.
  - Moving, updating, restoring, or archiving an application uses Pillow Light's `Toast` / `Toaster` / `use-toast` (`src/components/ui/toast.tsx`, `toaster.tsx`, `use-toast.ts` on `@radix-ui/react-toast`) positioned bottom-center (`--toast-bottom` clears the mobile sticky `Add application` bar, `no-print`, `6s` auto-dismiss paused on hover/focus, no close button or decorative icon box) with concise action copy (`Moved … to …`, `Updated … to …`, `Restored … to …`, `Archived …`), a Pillow Light `ToastAction` `Undo` button, an optional `View card` button when hidden by active filters, and a polite `sr-only` `role="status"` Undo confirmation without stealing focus. Archived applications live in a dedicated `Archived (N)` menu with focus management, `Restore`, and `Delete`.
  - Each application card embeds a linked resume box (`bg-muted/25 rounded-xl p-2.5`) with direct actions to open the linked resume in the editor, preview it, or create a tailored duplicate copy (`Duplicate & tailor copy`), plus a live local JD keyword match percentage (`tabular-nums`).

## Job Tracker Structured Location, UMP/UMK Reference & Posting Platform (2026-11-26)

- **Data layer and freshness:**
  - Region list: 38 provinces and 514 kabupaten/kota from the Kemendagri 2025 codes, bundled once in `src/data/indonesiaRegions.ts` because it changes rarely and must work offline.
  - Wage reference: a bundled 2026 snapshot (`src/data/indonesiaWages.snapshot.ts`, 38 UMP + 139 UMK) loaded on demand as its own chunk, plus `GET /api/wages` (Vercel Edge) that reads Refnusa `/v1/wages/ump` and `/v1/wages/umk`, chooses the newest loaded year, normalizes the rows, and caches for 24 hours with stale-while-revalidate.
  - Client cache: `localStorage` for 24 hours; the snapshot is always the fallback, so the form still shows a wage reference offline, in guest mode, or when the proxy is unavailable.
  - Every reference carries its year, source instrument, effective date and official source URL. UMK wins when recorded; otherwise the province UMP is shown with the neutral line `No UMK is listed for {regency}, so the {province} provincial minimum is shown.` DKI Jakarta therefore correctly shows its UMP.
- **Form anatomy (`JobFormDialog`):**
  - `Location` is no longer free text. Two dependent native selects (`Province`, then `City / Regency`) sit in one row; the regency select is disabled until a province is chosen and its placeholder says `Select a province first`. `Outside Indonesia / other` reveals a single free-text field for international or remote roles.
  - The derived `location` string is `"{City / Regency}, {Province}"`, preserving board/list display and search while the codes (`provinceCode`, `regencyCode`) provide a reliable wage lookup.
  - The wage card sits directly under the selects: a `UMK {year}` / `UMP {year}` badge, scope name, `tabular-nums` monthly amount, `Governor decree` or `BPS statistics table`, effective date, and a `Source` link. It is a bordered card on `bg-muted/30`, not a left-stripe callout.
  - `Job posting platform` shares a row with `Job posting link` (`sm:grid-cols-3`, platform one column, URL two). Selecting a URL auto-detects LinkedIn, JobStreet, Glints, Kalibrr, Dealls, Indeed and Tech in Asia from the hostname; manual choice wins, and clearing the platform re-enables detection.
  - `Industry` sits beside `Stage` and `Work mode` in the three-column row, with 18 categories plus `Other` and a `Select industry` placeholder. `Applied date` and `Interview date` share the next two-column row; both are native date inputs with no helper prose.
- **Board, list and archived rows:** platform appears as a muted outline badge beside the role title in list/archived rows and in the card meta row; industry appears as a muted tag in the card meta row and in the list subtitle; both are shown only when set. Interview date renders as a calendar chip (`Interview Dec 3`) in the Kanban footer, the list stage cell, and the archived Dates column; a date that has not passed uses the primary tint, a past date stays muted, and `formatInterviewDate` omits the year for the current year. The full location is available as a `title` when the Kanban meta truncates at 140px. Platform and industry labels are part of the instant-search haystack.
- **Responsive and accessibility:** all form inputs and selects are `h-11` (44px) with `text-base sm:text-sm` to avoid iOS zoom; employment/progress chips and small resume actions keep their `h-8` visual but gain a 44px pseudo hit area; the dialog close control has a 44px pseudo hit area. The form uses `min-w-0` so long native select options cannot widen the dialog past 390px. Dialog description and helper prose were removed after the focus test; the disabled city placeholder already explains the dependency.
- **Persistence:** `province_code`, `regency_code`, `job_platform`, `industry` (empty-string defaults) and `interview_date` (nullable) are additive columns, mapped by `jobRow.ts` and accepted by the MCP `create_job`/`update_job` tools; `list_jobs` can filter by platform or industry. Existing free-text `location` rows remain valid and open in the manual location mode.

## Job tracker: insights and stage columns (current)

Stage distribution and daily activity sit above search and filters. A single `Filters` button in the toolbar opens `JobFilterDialog` covering stage, interview/test step, work mode, employment type, posting platform, industry, upcoming interview, and unlinked resume, synced with Insights stage/period filters. When active, the `Filters` button switches to `bg-accent text-primary border-primary/30`, shows an active count pill, and provides a paired `×` clear button with no separate chip row below the toolbar. Stage columns stay in a single horizontal row; only the board scrolls when space is limited. Each column has a solid light stage tint and a compact uppercase badge: violet for Applied, cobalt for In progress, emerald for Offer, and rose for Rejected. The white count has a stage-colored edge and 4px overhang. Cards start with the current stage dropdown and a flat ghost actions icon button (no pillow container), separated from the two-line role and company by a divider. Below the company, a date tile and event label open the scheduling field; a separate calendar icon exports the date. Undated cards show `Set schedule`. Past dates are muted. The footer contains the applied date. Resume preview and editing are distinct menu actions; keyword coverage is available in the edit form and list.

The four columns are `Applied`, `In progress`, `Offer`, and `Rejected`. A single status menu groups Applied, an `In progress` section for the six interview/test steps, and an `Outcome` section for Offer and Rejected. Unselected items render as plain regular text with no container or bullet dot; the active menu row renders with a full-width soft-colored fill container, bold matching stage text, and a checkmark. Each interview/test choice belongs to the In progress column. An existing card in that column without a step shows `Choose status`. Only the In progress column offers scheduling (`Set schedule` when undated, or a clickable date tile + `.ics` export when scheduled). Offer and Rejected retain the last scheduled step and date as read-only history using the same calendar date tile (`[MMM / DD]` + two-line stage/status label and year) without `Set schedule` or edit triggers. `View card` opens a moved application without clearing filters. Archive restoration returns to the recorded stage and step; older archives without an origin show `Restore to…`.

New application forms begin with company, role and stage. `More details` expands the remaining fields without resetting them. The form body scrolls separately from its save and cancel controls. A resume must be selected before duplicating it; saving the application commits the new link.

Kanban columns (`KanbanColumn`) and cards (`KanbanCard`) are memoized boundaries, with card stage and action dropdown items evaluated lazily only while a menu is open (`StageDropdown`, `JobActionsMenu`), and `JobFilterDialog` / `JobFormDialog` short-circuited when closed. Column `dragleave` validates pointer coordinates against the lane rect when `relatedTarget` is `null` so crossing inner text, SVG, or pseudo-guard boundaries never toggles drop-target rings. While dragging a card, the browser's translucent bitmap ghost is replaced by a GPU-composited floating card proxy (`.job-drag-proxy` / `.job-card-floating`) driven via `requestAnimationFrame` + `translate3d`: the lifted card elevates with a layered shadow, `scale(1.03)`, and subtle horizontal velocity tilt (`--drag-tilt`), the origin slot dims into a dashed placeholder (`.job-card[data-dragging='true']`), and dropping into a new column plays a 200ms `--ease-out` settle (`job-card-settle`), all gated under `@media (prefers-reduced-motion: no-preference)`. In `JobTrackerStats`, the 52–53 week heatmap grid (`HeatmapGrid`) uses a single grid ref (`button[data-iso="..."]`) and CSS `[@media(hover:hover)]:hover:ring-1` rather than per-cell React hover state, and `StudioDonutChart` resizes the canvas backing buffer only when `size` or `devicePixelRatio` changes.

## Conflict Dialog: Resume Changed Elsewhere (2026-11-26)

- Dipicu oleh guard optimistik `version` saat resume aktif berubah di tab lain atau melalui Cevee MCP.
- Menggunakan `AlertDialog` dengan bahasa visual yang sama seperti `ConfirmDialog`:
  - Ikon amber (`bg-amber-50 text-amber-600`) — ini keputusan merge, bukan aksi destruktif, sehingga tidak memakai merah.
  - Judul sentence case: `This resume changed elsewhere`.
  - Deskripsi menyebut judul resume dan menjelaskan dua pilihan tanpa jargon teknis.
- Dua aksi eksplisit:
  - `Reload latest` (cancel/secondary) — memuat versi terbaru dan membuang draft lokal; menjadi default aman saat dialog ditutup.
  - `Keep mine` (primary) — menulis draft lokal di atas versi terbaru dengan versi baru.
- Dialog diberi `no-print` dan tidak pernah muncul di hasil cetak PDF.

## Review status (2026-10-25)

PDF Export & Typographic Layer Audit:
- **Zero Type 3 Fonts:** Preloading all Inter weights (`400`, `500`, `600`, `700`) via `document.fonts.load` + `await document.fonts.ready` before `window.print()` prevents Chromium synthetic bolding and eliminates Type 3 procedural font output (`/CharProcs`). All fonts embed cleanly as CID TrueType (Type0/CIDFontType2).
- **Font Synthesis Guard:** Explicit `font-synthesis: none !important;` on `.a4-page-sheet`, `.resume-a4-page`, and `@media print` ensures browser engine never fakes bold outlines.
- **Normal Letter-Spacing on Candidate Name & Calibrated Contact Density:** Candidate `h1` updated from `tracking-tight` (-0.025em) to `tracking-normal` / `letter-spacing: normal` to guarantee consistent ASCII `0x20` word space in ATS text extraction. Rest of header and body preserves calibrated Inter tracking (`-0.011em`) and relocation text merged into location span, ensuring dense contact information (location, relocation, email, phone, and 3+ portfolio links) fits cleanly in a single line on the 184mm A4 canvas.
- **Calibrated Physical Margins for Standard ATS V1:** Top and bottom margins recalibrated from `10mm / 12mm` to `7.00mm / 7.00mm` (`padding: 7mm 13mm 7mm 13mm`), expanding effective printable height to `283mm` (`maxPageHeightPx: 1050`) for dense A4 single-page and multi-page layouts.
- **True Unicode Text Bullets (Layout 1, 2, 3):** Universal and reference bullet lists (`ul li::marker`) enforce `content: '•  ' !important;`, ensuring bullet dots are emitted as Unicode `U+2022` text characters in the PDF text layer rather than visual-only graphic circle paths. Layout 2 (`standard-ats-v2`) preserves exact `27.0217pt` text indent without `position: relative` stacking order displacement.
- **Preservasi Display Label Tautan Profil (Layout 2):** Tautan header menampilkan label display pilihan pengguna (`link.label || link.url`) dengan atribut `title={link.url}` dan hyperlink `/URI` aktif agar tetap 100% terbaca dan dapat diekstrak oleh parser ATS tanpa mengubah teks visual menjadi URL panjang.

## Review status (2026-10-20)

`npm run build` and lint pass. Better Design review gates pass:
`check-comprehension` on the dashboard home (segmented view toggle treated as one
grouped action), and `inspect-spacing` at 1440, 1728 and 390 with all layout roles
matching the Pillow comfortable density. Fixed in the 2026-10-20 pass: toolbar search
input raised `h-9` → `h-11` (inputs cannot carry pseudo guards), main content
padding moved onto the spacing token scale (`pt-8 pb-24 sm:py-12`), and the "Create
resume" CTA was returned to the title row once the real click bug was traced to the
force-mounted closed dropdown portal (see Conventions). Accepted findings:
the sort and view-toggle triggers report ~36px visible rects because their pseudo
guards are invisible to the spacing engine — both are verified with real clicks
(portal-based dropdowns must be detected via `[data-radix-popper-content-wrapper]` at
document level, not inside `main`). Also accepted: `h-9` text buttons (DS default,
WCAG AA min 24px met) and the A4 preview's mm-based print padding. Post-revert spot
check screenshots at 1440 and 390 confirm the title-row CTA placement.

If a restyle is ever wanted, catalog candidates: Marigold (recruiting, warm orange),
Interior (tactile, square, crafted), Column (corporate fintech, trustworthy blue),
Atelier (editorial calm), Precision (dense CRM, indigo). Cevee keeps its own design; none
is installed unless you pick one.
