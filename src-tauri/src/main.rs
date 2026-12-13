// Sin esto, la versión final abriría una consola junto a la ventana.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    scriptube_lib::run()
}
