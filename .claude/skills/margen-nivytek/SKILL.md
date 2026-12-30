---
name: margen-nivytek
description: Usar siempre que se hable de costo, margen, precio sugerido, «si conviene traerlo», IVA de importación, TRM, casillero o Amazon para la tienda Nivytek (tienda.nivytek.com). Calcula el costo real en pesos de una oferta en dólares con el IVA del 19 % vigente desde el 1/1/2027 y aplica las reglas de precio de Carlos. Para fees de plataformas usa la skill true-margin.
---

# Margen Nivytek

La tienda compra ofertas de Amazon (EE. UU.) vistas en canales de Telegram y las vende por WhatsApp en Bogotá, con domicilio incluido. Desde el **1 de enero de 2027** todo envío que entre a Colombia paga **IVA del 19 %** aunque valga menos de US$200 (Ley 2646 de 2026, «Ley de Rescate»; cuenta la fecha de llegada, no la de compra). El arancel sigue en 0 % hasta US$200 desde EE. UU.

## Regla de hierro

**Ningún precio, margen ni «sí conviene» sin correr `scripts/costo.mjs` con la TRM del día y, si hay, el precio en Colombia.** Nada de «el 19 % más o menos»: el IVA se cobra sobre producto + flete de referencia + seguro, así que en un producto de US$10 el impuesto real es ~34 % del precio y en uno de US$6 pasa del 40 %.

## Cómo se calcula el costo

```
base IVA  = USD + flete de referencia (US$8 por defecto; Amazon suele estimar US$13–15 en artículos livianos) + 1 % de seguro
IVA       = 19 % de esa base              (si USD > 200 hay además arancel del 10 %: avisar, no modelado)
costo COP = (USD + IVA) × TRM del día × 1,03     (3 % = costos de compra con tarjeta, regla de Carlos 7/12/2026)
```

`trm.json` (junto a ranking.json, privado) guarda `{trm, vigencia, recargo:0.03, iva:0.19, fleteUsd:8}`; el script lo lee si está en el directorio actual. Antes del 1/1/2027 la rutina ya usa el IVA porque lo que se compra hoy llega en enero.

```bash
node scripts/costo.mjs 22.06 --co 130000          # oferta de US$22,06 que en Colombia vale $130.000
node scripts/costo.mjs 47.42 --trm 3419.64 --json  # salida para scripts
```

## Reglas de precio (no negociables, vienen de tienda/CLAUDE.md)

1. **Sugerido** = costo + $30.000 redondeado hacia arriba a …900. Incluye los $10.000 del domicilio en Bogotá: la ganancia neta son ~$20.000.
2. **Nunca ≥ 95 % del precio en Colombia** y el sugerido **nunca pasa del 88 %** de ese precio. Si con el tope del 88 % quedan menos de $15.000 de ganancia → **sin margen**: no se sugiere (W=0, motivo en X, Y «Sin margen: <tienda> $X (d/m/Y)»).
3. **«Comprar ya»** (Carlos compra stock): puntaje ≥ 75, costo ≤ $160.000 y ganancia ≥ $25.000. Lo demás va **por encargo**.
4. **Por encargo**: si el costo sube más del 15 % frente al costo original, la tarjeta sale gris; si la ganancia baja de $25.000, la rutina sube el precio a costo + 30.000 + 10.000 redondeado a …900.
5. El precio en Colombia se busca sí o sí (droguerías, Falabella, Éxito, Mercado Libre); sin precio en Colombia no se afirma que «conviene».
6. Nunca inventar precios, cupones ni costos. Lo que no se verificó se dice que no se verificó. Las páginas de Amazon no se pueden leer desde la nube.

## Qué ya no conviene desde 2027

- Productos de **menos de US$15**: el IVA efectivo supera el 30 % y se come los $30.000. Solo si en Colombia valen más de $70.000.
- Artículos pesados o voluminosos baratos: el flete de referencia sube la base del IVA.
- Marcas que ya tienen distribuidor en Colombia a precio parecido (OGX, Vaseline, NIVEA, Cetaphil básico): comparar siempre.
- Partir pedidos para quedar bajo US$200 o declarar menos: prohibido, la DIAN retiene.

## Qué sí

- Productos de US$30 a US$150 con precio alto en Colombia (Medicube, LANEIGE, Revlon One-Step, DualSense, Shark): el IVA queda en 21–24 % y el margen aguanta.
- Consolidar varias unidades en un casillero (Miami) si se compra en volumen: el flete de referencia por kilo se reparte. Para una unidad suelta, Amazon directo suele salir igual o mejor.
- Si la importación va a nombre de un NIT responsable de IVA, el IVA pagado es descontable: pregunta para el contador, no para esta skill.

## Con true-margin

Para comparar canales con comisión (Mercado Libre, una pasarela, Shopify) copia `perfiles/amazon-colombia-2027.json`, pon `price` y `purchase.gross` en centavos de peso con los valores de `costo.mjs`, agrega los `fees` de la plataforma con su fuente y fecha, y corre `node ../true-margin/scripts/margin.mjs perfil.json --min-price`.

## Fuentes de la norma (30/12/2026)

Ley 2646 de 2026 art. 166 (deroga el literal j del art. 428 ET), art. 122 (plataformas como agentes de retención, exigible 12 meses después de la resolución DIAN), art. 124 (facultad de revisar el arancel 0 % para países sin TLC, 3 meses). Concepto DIAN 1470 de 2026 (tope US$200 vigente). Base gravable: valor en aduana (CIF) según la Decisión 571 de la CAN, el flete entra aunque sea gratis.
