<?php
declare(strict_types=1);

/**
 * BattleEgg Portal - sumber tunggal versi build, stamp aset, dan import map.
 * Build dihitung dari waktu+ukuran seluruh file js/ dan css/ serta index.php,
 * sehingga setiap unggahan lewat File Manager otomatis menghasilkan versi baru.
 */

const BATTLEEGG_DATA_VERSION = 2;

function battleegg_root(): string
{
    return __DIR__;
}

/** @return string[] path relatif seluruh aset aplikasi */
function battleegg_asset_files(): array
{
    static $cache = null;
    if ($cache !== null) return $cache;

    $root = battleegg_root();
    $out  = [];
    if (is_file($root . '/index.php')) $out[] = 'index.php';

    foreach (['js', 'css'] as $dir) {
        $path = $root . '/' . $dir;
        if (!is_dir($path)) continue;
        try {
            $it = new RecursiveIteratorIterator(
                new RecursiveDirectoryIterator($path, FilesystemIterator::SKIP_DOTS),
                RecursiveIteratorIterator::LEAVES_ONLY
            );
            foreach ($it as $file) {
                if (!$file->isFile()) continue;
                $ext = strtolower($file->getExtension());
                if ($ext !== 'js' && $ext !== 'css') continue;
                $out[] = str_replace('\\', '/', substr($file->getPathname(), strlen($root) + 1));
            }
        } catch (Throwable $e) { /* folder tak terbaca: abaikan */ }
    }

    sort($out);
    $cache = $out;
    return $out;
}

function battleegg_build(): string
{
    static $build = null;
    if ($build !== null) return $build;

    $root = battleegg_root();
    $sig  = [];
    foreach (battleegg_asset_files() as $rel) {
        $abs   = $root . '/' . $rel;
        $sig[] = $rel . ':' . (int) @filemtime($abs) . ':' . (int) @filesize($abs);
    }
    $sig[] = 'data:' . BATTLEEGG_DATA_VERSION;
    $build = substr(md5(implode('|', $sig)), 0, 10);
    return $build;
}

/** URL aset dengan stamp waktu-modifikasi. */
function asset(string $rel): string
{
    $rel = ltrim($rel, '/');
    $abs = battleegg_root() . '/' . $rel;
    $v   = is_file($abs) ? (int) @filemtime($abs) : 0;
    return $rel . ($v > 0 ? '?v=' . $v : '');
}

/**
 * Import map untuk SEMUA modul di js/.
 * Kunci dipetakan tanpa query, nilai memakai stamp mtime, sehingga sub-import
 * seperti `import './config.js'` di dalam app.js ikut mengambil berkas terbaru.
 *
 * @return array<string,string>
 */
function battleegg_import_map(): array
{
    $root = battleegg_root();
    $map  = [];
    foreach (battleegg_asset_files() as $rel) {
        if (strtolower(pathinfo($rel, PATHINFO_EXTENSION)) !== 'js') continue;
        $abs = $root . '/' . $rel;
        $v   = (int) @filemtime($abs);
        $key = './' . $rel;
        $map[$key] = $key . ($v > 0 ? '?v=' . $v : '');
    }
    return $map;
}

function battleegg_import_map_json(): string
{
    return json_encode(
        ['imports' => (object) battleegg_import_map()],
        JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT
    );
}