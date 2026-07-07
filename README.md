# Teleprompt Studio

Aplicativo mobile-first para gravar videos usando a camera do celular e ler o roteiro em um teleprompter sobreposto.

## Recursos

- Camera com microfone e gravacao no navegador
- Roteiro rolando sobre o preview da camera
- Controle de velocidade, tamanho da fonte, altura do texto e opacidade
- Contagem regressiva antes da gravacao
- Espelhamento para camera frontal
- Modelos de roteiro e criador rapido
- Download do video gravado
- PWA basico para uso offline depois do primeiro carregamento

## Como testar

Abra `index.html` em um servidor local:

```bash
python -m http.server 5173
```

No computador, acesse `http://127.0.0.1:5173`.

Para usar no celular com camera, o navegador exige um contexto seguro. Publique a pasta em uma hospedagem HTTPS, como GitHub Pages, Netlify ou Vercel. Em rede local por HTTP, a camera normalmente sera bloqueada no telefone.
