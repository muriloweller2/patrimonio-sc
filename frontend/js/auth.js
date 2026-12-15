// patrimonio-sc — Autenticação Google

let _usuarioAtual = null;

async function iniciarAuth() {
  // Tentar restaurar sessão do IndexedDB
  const salvo = await authLer();
  if (salvo && salvo.id_token) {
    // Verificar se o token ainda é válido (exp no payload JWT)
    if (tokenValido(salvo.id_token)) {
      _usuarioAtual = salvo;
      return true;
    }
  }
  return false;
}

function tokenValido(idToken) {
  try {
    const payload = JSON.parse(atob(idToken.split('.')[1]));
    return payload.exp * 1000 > Date.now();
  } catch (e) {
    return false;
  }
}

function login() {
  if (!APP_CONFIG.GOOGLE_CLIENT_ID) {
    mostrarErroLogin('Client ID do Google não configurado. Veja as instruções de configuração.');
    return;
  }

  const params = new URLSearchParams({
    client_id:     APP_CONFIG.GOOGLE_CLIENT_ID,
    redirect_uri:  window.location.origin + window.location.pathname.replace(/[^/]*$/, ''),
    response_type: 'id_token',
    scope:         'openid email profile',
    nonce:         crypto.randomUUID(),
    prompt:        'select_account',
  });

  window.location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + params;
}

async function processarRedirectLogin() {
  // Capturar token do fragment (#id_token=...)
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const idToken = hash.get('id_token');
  if (!idToken) return false;

  // Limpar hash da URL sem recarregar
  history.replaceState(null, '', window.location.pathname);

  try {
    const payload = JSON.parse(atob(idToken.split('.')[1]));
    _usuarioAtual = {
      id_token: idToken,
      email:    payload.email,
      nome:     payload.name || payload.email,
      foto:     payload.picture || '',
      exp:      payload.exp,
    };
    await authSalvar(_usuarioAtual);
    return true;
  } catch (e) {
    mostrarErroLogin('Erro ao processar login: ' + e.message);
    return false;
  }
}

async function logout() {
  _usuarioAtual = null;
  localStorage.removeItem('perfil');
  await authLimpar();
  window.location.reload();
}

function usuarioAtual() {
  return _usuarioAtual;
}

function mostrarErroLogin(msg) {
  const el = document.getElementById('login-erro');
  if (el) { el.textContent = msg; el.classList.remove('oculto'); }
}
