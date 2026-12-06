# 3. Reglas de negocio

1. Cantidades enteras positivas en la unidad del alimento.
2. Un lote es elegible si tiene existencias y su caducidad es igual o posterior a la fecha de salida.
3. Surte primero los lotes elegibles con fecha de caducidad más próxima (FEFO). Si dos lotes tienen la misma caducidad, usa primero el de menor `IdLote`.
4. Una solicitud se confirma cuando se surten todos sus renglones.
5. Una salida debe corresponder al mismo alimento que el renglón solicitado.
6. Si falta producto para surtir un renglón, la transacción se revierte.