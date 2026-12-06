# 1. Introducción y alcance

## Descripción

Se desarrolla un sistema para **recibir donaciones de alimentos, controlar inventario por lote y surtir solicitudes de organizaciones beneficiarias**. Cada salida debe poder rastrearse hasta su lote y su donante.

## Objetivo

Garantizar la trazabilidad completa de los alimentos: de la donación (donante y lote) a la entrega (organización beneficiaria y solicitud).

## Alcance

- Registro de donantes, alimentos, organizaciones beneficiarias.
- Recepción de lotes con fecha de recepción, caducidad y existencia.
- Captura de solicitudes con renglones por alimento y cantidad.
- Surtido de solicitudes consumiendo primero los lotes que caducan antes (FEFO).
- Registro de salidas por lote y trazabilidad hasta donante.
- Auditoría de cambios, seguridad/cifrado y reportes.

## Fuera de alcance (en esta versión)

- Facturación, contabilidad y logística de transporte.
- App móvil nativa (se ofrece interfaz web responsive).