// Peças usadas por mais de um chamado do turno da noite.
export const _ = (pt, en) => ({ pt, en });
// uma pergunta: a primeira opção escrita é a certa; "pos" diz em que lugar ela aparece na tela
export const op = (texto, fb) => ({ texto, ok: false, fb });
export const certa = (texto, fb) => ({ texto, ok: true, fb });
export const dois = n => String(n).padStart(2, '0');
// números sempre iguais, para o log sair igual em toda máquina
export function dado(semente) { let s = semente; return n => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * n); }; }
export const hora = s => `${dois(Math.floor(s / 3600) % 24)}:${dois(Math.floor(s / 60) % 60)}:${dois(s % 60)}`;
export const FAROL = 'git@github.com:centro/farol.git';
// comandos dos cenários: escrever um arquivo linha a linha e fazer um commit com o nome de um colega
export const gravar = (arq, linhas) => `cat > ${arq} <<'FIM'\n${linhas.join('\n')}\nFIM`;
export const como = nome => `git -c user.name=${nome} -c user.email=${nome.toLowerCase()}@centro.local`;
// a esteira mais simples do curso: um job que roda testes.sh em cada push na main e em cada pull request
export const ESTEIRA = ['name: esteira', 'on:', '  push:', '    branches: [main]', '  pull_request:', 'jobs:', '  testes:', '    runs-on: ubuntu-latest', '    steps:', '      - uses: actions/checkout@v7', '      - name: Testes', '        run: bash testes.sh'];
// uma imagem do cluster: um servidor pequeno que se recusa a subir quando falta alguma das variáveis pedidas
export const servidor = (nome, versao, vars = [], porta = 8080, sai = 'ok') => ({ arquivos: { Dockerfile: ['FROM busybox:1.36', 'WORKDIR /app', 'COPY . .', 'RUN chmod +x iniciar.sh', `ENV VERSAO=${versao}`, 'USER 1000', 'CMD ["./iniciar.sh"]'],
  'iniciar.sh': ['#!/bin/sh', `echo "${nome} $VERSAO: lendo a configuracao"`, ...vars.map(v => `[ -n "$${v}" ] || { echo "erro: a variavel ${v} nao foi definida" >&2; exit 1; }`), `echo "${nome} no ar na porta ${porta}"`, `exec httpd -f -p ${porta} -h /app/www`], 'www/index.html': `${nome} ${versao}`, 'www/saude': sai } });
// um Deployment linha a linha; "sonda" e "env" entram já recuados
export const implanta = (nome, imagem, { replicas = 1, env = [], sonda = [], api = 'apps/v1', rotulo = nome } = {}) => [`apiVersion: ${api}`, 'kind: Deployment', 'metadata:', `  name: ${nome}`, 'spec:', `  replicas: ${replicas}`, '  selector:', '    matchLabels:', `      app: ${nome}`, '  template:', '    metadata:', '      labels:', `        app: ${rotulo}`, '    spec:', '      containers:', `        - name: ${nome}`, `          image: ${imagem}`, ...(env.length ? ['          env:', ...env.flatMap(([n, v]) => [`            - name: ${n}`, `              value: ${v}`])] : []), ...sonda];
export const sonda = (caminho, porta = 8080, tipo = 'readinessProbe') => [`          ${tipo}:`, '            httpGet:', `              path: ${caminho}`, `              port: ${porta}`, '            periodSeconds: 5'];
export const servico = (nome, destino = 8080, app = nome) => ['apiVersion: v1', 'kind: Service', 'metadata:', `  name: ${nome}`, 'spec:', '  selector:', `    app: ${app}`, '  ports:', '    - port: 80', `      targetPort: ${destino}`];
