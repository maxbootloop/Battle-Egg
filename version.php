<?php
declare(strict_types=1);

require __DIR__ . '/bootstrap.php';

$build = battleegg_build();

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
header('Pragma: no-cache');
header('X-BattleEgg-Build: ' . $build);
header('Access-Control-Allow-Origin: *');

echo json_encode([
    'build'       => $build,
    'dataVersion' => BATTLEEGG_DATA_VERSION,
    'files'       => count(battleegg_asset_files()),
    'serverTime'  => time(),
], JSON_UNESCAPED_SLASHES);