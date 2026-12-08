let token = localStorage.getItem("anichat_token") || "";

function pintarUsuario(u) {
  const el = document.getElementById("estadoUsuario");
  if (!u) {
    el.textContent = "Sesión: No iniciada";
    return;
  }
  el.textContent = `Sesión: ${u.nombre} (${u.email}) | Rol: ${u.rol} | Plan: ${u.plan}`;
}

async function registrar() {
  const nombre = document.getElementById("nombre").value.trim() || "Usuario Prueba";
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value.trim();

  const res = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ nombre, email, password }),
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error || "Error al registrar");

  token = data.token;
  localStorage.setItem("anichat_token", token);
  pintarUsuario(data.usuario);
}

async function login() {
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value.trim();

  const res = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (!res.ok) return alert(data.error || "Error al iniciar sesión");

  token = data.token;
  localStorage.setItem("anichat_token", token);
  pintarUsuario(data.usuario);
}

async function activarPremiumPrueba() {
  if (!token) return alert("Primero inicia sesión.");

  const sesionRes = await fetch("/api/pagos/crear-sesion", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  const sesionData = await sesionRes.json();
  if (!sesionRes.ok) return alert(sesionData.error || "Error al crear sesión");

  const confRes = await fetch("/api/pagos/confirmar-prueba", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ referencia: sesionData.referencia }),
  });
  const confData = await confRes.json();
  if (!confRes.ok) return alert(confData.error || "Error al confirmar pago");

  pintarUsuario(confData.usuario);
  document.getElementById("estadoPago").textContent = confData.mensaje;
}

async function enviarChat() {
  if (!token) return alert("Primero inicia sesión.");
  const mensaje = document.getElementById("mensajeChat").value.trim();
  if (!mensaje) return;

  const res = await fetch("/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ mensaje }),
  });
  const data = await res.json();
  if (!res.ok) {
    document.getElementById("salidaChat").textContent = JSON.stringify(data, null, 2);
    return;
  }

  document.getElementById("salidaChat").textContent =
    `Herramientas MCP: ${(data.herramientas_mcp || []).join(", ")}\n\n` +
    `${data.respuesta}`;
}

(async function cargarPerfilInicial() {
  if (!token) return;
  const res = await fetch("/api/auth/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.ok) {
    const data = await res.json();
    pintarUsuario(data.usuario);
  }
})();