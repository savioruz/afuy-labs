fn main() {
    println!("cargo:rerun-if-env-changed=AFUY_UPDATE_ENDPOINT");
    println!("cargo:rerun-if-env-changed=AFUY_UPDATE_PUBLIC_KEY");
    for key in ["AFUY_UPDATE_ENDPOINT", "AFUY_UPDATE_PUBLIC_KEY"] {
        if std::env::var(key).map_or(true, |value| value.trim().is_empty()) {
            panic!("{key} must be supplied at build time");
        }
    }
    tauri_build::build()
}
