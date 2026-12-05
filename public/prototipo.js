// Protótipo de celular: encaixa o aparelho na altura da janela, mostra a hora e leva o app direto para uma tela.
(() => {
  const palco = document.getElementById("palco"), app = document.getElementById("app");

  // O aparelho tem o tamanho de um celular de verdade (390 × 844); se a janela for menor, ele encolhe por inteiro.
  function encaixar() {
    const alto = palco.offsetHeight, largo = palco.offsetWidth;
    const escala = Math.min(1, (window.innerHeight - 72) / alto, (window.innerWidth - 32) / largo);
    palco.style.setProperty("--escala", escala.toFixed(3));
  }
  window.addEventListener("resize", encaixar);
  encaixar();

  const hora = document.getElementById("hora");
  const relogio = () => { hora.textContent = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); };
  relogio();
  setInterval(relogio, 15000);

  // Atalhos: trocam a tela dentro do app (mesmo site, então dá para mexer no endereço da moldura).
  const botoes = [...document.querySelectorAll("[data-rota]")];
  function marcar() {
    let rota = "";
    try { rota = app.contentWindow.location.hash.slice(1) || "inicio"; } catch { /* outra origem: não marca */ }
    botoes.forEach((b) => b.setAttribute("aria-current", String(b.dataset.rota === rota)));
  }
  botoes.forEach((b) => b.addEventListener("click", () => {
    try { app.contentWindow.location.hash = b.dataset.rota; } catch { app.src = "/#" + b.dataset.rota; }
    app.focus();
    setTimeout(marcar, 50);
  }));
  app.addEventListener("load", () => {
    marcar();
    try { app.contentWindow.addEventListener("hashchange", marcar); } catch { /* ignora */ }
  });

  document.getElementById("recarregar").addEventListener("click", () => { try { app.contentWindow.location.reload(); } catch { app.src = app.src; } });
  document.getElementById("abrir").addEventListener("click", () => { window.open("/", "_blank", "noopener"); });
})();
