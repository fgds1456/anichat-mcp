const express = require("express");
const Stripe = require("stripe");
const { verificarAuth } = require("../middleware/authMiddleware");
const { runQuery, getOne } = require("../db/cuentasDb");

const router = express.Router();

function getStripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || key.includes("tu_clave")) return null;
  return new Stripe(key);
}

// Crear sesión o intención de pago en modo prueba
router.post("/crear-sesion", verificarAuth, async (req, res) => {
  try {
    const stripe = getStripeClient();
    const referencia = `sandbox_sub_${req.user.id}_${Date.now()}`;

    await runQuery(
      `INSERT INTO suscripciones (usuario_id, proveedor, estado, referencia_sesion)
       VALUES (?, 'stripe_sandbox', 'pendiente', ?)`,
      [req.user.id, referencia]
    );

    if (stripe) {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "mxn",
              product_data: {
                name: "AniChat Plan PREMIUM (Modo Prueba)",
                description: "Acceso completo al catálogo exclusivo y funciones avanzadas.",
              },
              unit_amount: 9900,
            },
            quantity: 1,
          },
        ],
        metadata: {
          usuario_id: String(req.user.id),
          referencia,
        },
        success_url: "http://localhost:3000/?pago=exito",
        cancel_url: "http://localhost:3000/?pago=cancelado",
      });

      return res.json({
        modo: "stripe_checkout_test",
        referencia,
        checkout_url: session.url,
      });
    }

    return res.json({
      modo: "sandbox_simulado",
      mensaje:
        "Sesión de prueba creada. Llama a POST /api/pagos/confirmar-prueba con la referencia para activar PREMIUM.",
      referencia,
      monto_mxn: 99,
    });
  } catch (error) {
    res.status(500).json({ error: "Error al crear sesión de pago.", detalle: error.message });
  }
});

// Confirmar pago en modo prueba / sandbox y pasar usuario a PREMIUM
router.post("/confirmar-prueba", verificarAuth, async (req, res) => {
  try {
    const { referencia } = req.body;

    const suscripcion = referencia
      ? await getOne(
          "SELECT * FROM suscripciones WHERE referencia_sesion = ? AND usuario_id = ?",
          [referencia, req.user.id]
        )
      : await getOne(
          "SELECT * FROM suscripciones WHERE usuario_id = ? ORDER BY id DESC LIMIT 1",
          [req.user.id]
        );

    if (suscripcion) {
      await runQuery(
        "UPDATE suscripciones SET estado = 'activa', actualizado_en = CURRENT_TIMESTAMP WHERE id = ?",
        [suscripcion.id]
      );
    } else {
      await runQuery(
        `INSERT INTO suscripciones (usuario_id, proveedor, estado, referencia_sesion)
         VALUES (?, 'stripe_sandbox', 'activa', ?)`,
        [req.user.id, `manual_sandbox_${Date.now()}`]
      );
    }

    await runQuery("UPDATE usuarios SET plan = 'PREMIUM' WHERE id = ?", [req.user.id]);

    const usuarioActualizado = await getOne(
      "SELECT id, nombre, email, rol, plan FROM usuarios WHERE id = ?",
      [req.user.id]
    );

    res.json({
      mensaje: "Pago de prueba confirmado. Tu plan ahora es PREMIUM.",
      usuario: usuarioActualizado,
    });
  } catch (error) {
    res.status(500).json({ error: "Error al confirmar pago de prueba.", detalle: error.message });
  }
});

module.exports = router;