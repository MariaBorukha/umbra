# Умбра · Источники подложки

## Карта

При показе карты со стилем Умбры или готовыми растровыми тайлами оставьте на карте видимую подпись со ссылками.

[OpenFreeMap](https://openfreemap.org/) [© OpenMapTiles](https://openmaptiles.org/) Data from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) ([ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)) · [Mapzen](https://registry.opendata.aws/terrain-tiles/)

## Рельеф

Высоты из [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) в формате Terrarium преобразованы в светотень. [Состав данных](https://github.com/tilezen/joerd/blob/master/docs/data-sources.md) зависит от региона и масштаба. Помимо SRTM используются другие модели высот.

[Обязательные сведения о поставщиках рельефа](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)

* Mapzen
* ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and
  funded under National Science Foundation awards 1043681, 1559691, and 1542736;
* Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017;
* Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM)
  Österreich;
* Canada terrain data contains information licensed under the Open Government
  Licence – Canada;
* Europe terrain data produced using Copernicus data and information funded by the
  European Union - EU-DEM layers;
* Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration
* Mexico terrain data source: INEGI, Continental relief, 2016;
* New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New
  Zealand and the New Zealand Government (All rights reserved);
* Norway terrain data © Kartverket;
* United Kingdom terrain data © Environment Agency copyright and/or database right
  2015. All rights reserved;
* United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data
  courtesy of the U.S. Geological Survey.

## Сборка

Для локальной сборки использованы [MapLibre GL JS 5.24.2](https://github.com/maplibre/maplibre-gl-js/tree/v5.24.2) (BSD-3-Clause) и шрифт Noto Sans Regular из OpenFreeMap. Подписи входят в растровые тайлы. В basemap.html встроены библиотека MapLibre GL JS и её лицензия. Файлы шрифта в поставку не входят.

## Границы

[geoBoundaries gbOpen UKR ADM1](https://www.geoboundaries.org/) · OpenStreetMap, Wambacher, 2017, UKR-ADM1-14850775. Обзорные границы получены из OpenFreeMap. Изменённые геоданные доступны по [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) в двух файлах — [обзорная карта](overview-ru.geojson) и [регионы](regions-ru.geojson).
