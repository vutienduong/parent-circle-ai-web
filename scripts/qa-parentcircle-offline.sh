#!/usr/bin/env bash
set -euo pipefail

WEB="$(pwd -P)"
RAILS="$(cd "${1:?Pass the isolated Rails checkout path}" && pwd -P)"
[[ ! -e "$RAILS/config/master.key" && ! -e "$RAILS/config/credentials.yml.enc" ]] || {
  echo "Refusing to run with Rails credential files present. Use the credential-free QA checkout."
  exit 1
}
if find "$RAILS" -maxdepth 1 -name '.env*' -print -quit | grep -q .; then
  echo "Refusing to run with dotenv files present."
  exit 1
fi
if find "$RAILS/config" -type f \( -name "*.key" -o -name "credentials*.yml.enc" -o -path "$RAILS/config/credentials/*" \) -print -quit | grep -q .; then
  echo "Refusing to use an unsanitized Rails checkout."
  exit 1
fi
[[ "${PARENTCIRCLE_QA_POSTGRES_PORT:-5432}" =~ ^[0-9]{1,5}$ ]]
[[ -x "$WEB/node_modules/.bin/next" ]]
unset OPENAI_API_KEY RAILS_MASTER_KEY
export OPENAI_API_KEY=''
export RAILS_ENV=test
export RACK_ENV=test
export SECRET_KEY_BASE="$(ruby -rsecurerandom -e 'print SecureRandom.hex(64)')"
export JWT_SECRET="$(ruby -rsecurerandom -e 'print SecureRandom.hex(32)')"
export DATABASE_URL="postgresql://parentcircle_qa:local-fixture-only@127.0.0.1:${PARENTCIRCLE_QA_POSTGRES_PORT:-5432}/parentcircle_qa_$(ruby -rsecurerandom -e 'print SecureRandom.hex(8)')"

scratch="$(mktemp -d)"
pids=()
cleanup() {
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
  for pid in "${pids[@]}"; do wait "$pid" 2>/dev/null || true; done
  rm -rf "$scratch"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

port() {
  node -e 'const s=require("node:net").createServer();s.listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'
}
wait_http() {
  local url="$1" pid="$2" label="$3" code
  for _ in {1..80}; do
    kill -0 "$pid" 2>/dev/null || { echo "$label stopped during startup"; return 1; }
    code="$(curl --silent --output /dev/null --write-out '%{http_code}' --max-time 5 "$url" || true)"
    [[ "$code" == 200 ]] && return 0
    sleep 1
  done
  echo "$label did not become ready"
  return 1
}
start_next() {
  PARENTCIRCLE_API_ORIGIN="$1" NEXT_TELEMETRY_DISABLED=1 node "$WEB/node_modules/next/dist/bin/next" dev -H 127.0.0.1 -p "$2" > "$scratch/web.log" 2>&1 &
  web_pid=$!
  pids+=("$web_pid")
  wait_http "http://127.0.0.1:$2/api/v1/chat/status" "$web_pid" Next
}

web_port="$(port)"
start_next '' "$web_port"
node "$WEB/scripts/qa-parentcircle-http.mjs" unavailable "$web_port"
kill "$web_pid"
wait "$web_pid" || true
pids=()

(
  cd "$RAILS"
  ruby test/services/openai_service_test.rb
  bundle exec rails db:create db:schema:load > "$scratch/database.log" 2>&1 || { echo 'Isolated Rails DB setup failed'; exit 1; }
  bundle exec rails runner '
    %w[one two].each do |fixture|
      User.create!(
        email: "parentcircle-qa-#{fixture}@example.test", password: "local-fixture-only-123",
        first_name: "Fictional", last_name: "Fixture", location: "QA-only", children_ages: [], parenting_goals: [], preferences: {}
      )
    end
  ' > "$scratch/seed.log" 2>&1 || { echo 'Unable to seed isolated fixture users'; exit 1; }
)
rails_port="$(port)"
(cd "$RAILS"; exec bundle exec rails server -e test -b 127.0.0.1 -p "$rails_port" -P "$scratch/rails.pid") > "$scratch/rails.log" 2>&1 &
rails_pid=$!
pids+=("$rails_pid")
wait_http "http://127.0.0.1:$rails_port/up" "$rails_pid" Rails
web_port="$(port)"
start_next "http://127.0.0.1:$rails_port" "$web_port"
node "$WEB/scripts/qa-parentcircle-http.mjs" integrated "$web_port"

(
  cd "$RAILS"
  bundle exec rails runner '
    %w[one two].each do |fixture|
      records = User.find_by!(email: "parentcircle-qa-#{fixture}@example.test").chat_messages
        .where(session_id: "parentcircle-offline-qa").order(:id)
      abort "Unexpected fixture record count" unless records.count == 2 && records.map(&:role) == %w[user assistant]
      abort "Fixture messages were mixed" unless records.first.content == "Fictional QA prompt #{fixture}"
      abort "Expected a local fallback" unless records.last.content.include?("gợi ý có sẵn")
    end
  ' > "$scratch/storage.log" 2>&1 || { echo 'Fixture storage check failed'; exit 1; }
)
echo 'PASS: unconfigured/503, local Rails status, authentication, honest no-key chat fallback, and isolated storage for two fixture accounts.'
