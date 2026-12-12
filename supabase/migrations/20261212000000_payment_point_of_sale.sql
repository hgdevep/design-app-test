-- Incremental migration; run transactionally through the migration runner.

ALTER TABLE public."MetodosPagoNegocios"
  ALTER COLUMN "bancoId" DROP NOT NULL,
  ALTER COLUMN "tipoIdentificacion" DROP NOT NULL,
  ALTER COLUMN identificacion DROP NOT NULL,
  DROP CONSTRAINT "MetodosPagoNegocios_tipo_check",
  DROP CONSTRAINT "MetodosPagoNegocios_identificacion_format_check",
  DROP CONSTRAINT "MetodosPagoNegocios_check";

ALTER TABLE public."MetodosPagoNegocios"
  ADD CONSTRAINT "MetodosPagoNegocios_tipo_check"
    CHECK (tipo IN ('PAGO_MOVIL', 'TRANSFERENCIA', 'PUNTO_VENTA')),
  ADD CONSTRAINT "MetodosPagoNegocios_identificacion_format_check"
    CHECK (tipo = 'PUNTO_VENTA' OR (
      "tipoIdentificacion" IS NOT NULL AND identificacion IS NOT NULL AND
      (("tipoIdentificacion" = 'CEDULA' AND identificacion ~ '^[0-9]{5,9}$')
        OR ("tipoIdentificacion" = 'RIF' AND identificacion ~ '^[VJ][0-9]{5,9}$')))),
  ADD CONSTRAINT "MetodosPagoNegocios_check"
    CHECK (
      (tipo = 'PUNTO_VENTA' AND "bancoId" IS NULL AND "tipoIdentificacion" IS NULL
        AND identificacion IS NULL AND telefono IS NULL AND beneficiario IS NULL AND "numeroCuenta" IS NULL)
      OR
      ("bancoId" IS NOT NULL AND (
        (tipo = 'PAGO_MOVIL' AND telefono IS NOT NULL AND telefono ~ '^04[0-9]{9}$'
          AND beneficiario IS NULL AND "numeroCuenta" IS NULL)
        OR
        (tipo = 'TRANSFERENCIA' AND telefono IS NULL AND beneficiario IS NOT NULL
          AND length(trim(beneficiario)) > 0 AND "numeroCuenta" IS NOT NULL AND "numeroCuenta" ~ '^[0-9]{20}$'))));

CREATE UNIQUE INDEX "MetodosPagoNegocios_punto_venta_negocio_key"
  ON public."MetodosPagoNegocios" ("negocioId") WHERE tipo = 'PUNTO_VENTA';

COMMENT ON TABLE public."MetodosPagoNegocios" IS
  'Métodos de pago del negocio. PUNTO_VENTA indica pago presencial en caja y no almacena datos bancarios.';
