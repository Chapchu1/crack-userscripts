# 독립성 시험 다시 실행하기

Node.js 22 이상, Playwright와 Chromium, Dexie, fflate가 필요하다. 저장소 루트에서 아래 명령을 실행한다. 테스트 중 브라우저의 HTTP 요청은 모의 페이지와 응답으로 처리하며 실제 대화나 AI 계정을 쓰지 않는다.

```sh
npm install --no-save --no-package-lock playwright@1.62.1 dexie@4.2.1 fflate@0.8.2
npx playwright install chromium
node tests/design/release.cjs
node tests/design/matrix.cjs
node tests/design/behavior.cjs
node tests/design/wish-notices.cjs
node tests/design/wish-recovery.cjs
node tests/design/wish-held-source.cjs
node tests/design/wish-correction-retry.cjs
node tests/design/wish-basis-retry.cjs
node tests/design/wish-relationship-guides.cjs
node tests/design/mobile-wish-layout.cjs
node tests/design/mobile-shortcut.cjs
node tests/design/mobile-inline.cjs
node tests/design/mobile-blocks.cjs
node tests/design/mobile-stats.cjs
node tests/design/wish-manual.cjs
node tests/design/wish-open-threads.cjs
node tests/design/wish-thread-edit.cjs
node tests/design/wish-memory-conflict.cjs
node tests/design/wish-log-edits.cjs
node tests/design/mobile-review.cjs
node tests/design/mobile-user-note.cjs
NOTE_MIX=1 node tests/design/mobile-user-note.cjs
node tests/design/wish-review-save.cjs
node tests/design/wish-review-reload.cjs
node tests/design/wish-review-send.cjs
node tests/design/wish-review-topics.cjs
node tests/design/mobile-room-button.cjs
node tests/design/mobile-room-overlay.cjs
node tests/design/mobile-keyboard.cjs
node tests/design/mobile-scroll.cjs
node tests/design/mobile-reading.cjs
node tests/design/mobile-work-update.cjs
node tests/design/mobile-draft.cjs
node tests/design/mobile-session.cjs
node tests/design/wish-keyboard.cjs
node tests/design/wish-typing.cjs
node tests/design/wish-local.cjs
node tests/design/wish-local-modules.cjs
node tests/design/wish-local-send.cjs
node tests/design/wish-local-ui.cjs
node tests/design/wish-auto.cjs
node tests/design/wish-auto-send.cjs
node tests/design/wish-play.cjs
node tests/design/wish-session.cjs
node tests/design/wish-auth.cjs
node tests/design/wish-residence.cjs
node tests/design/wish-home-index.cjs
node tests/design/wish-home-ui.cjs
node tests/design/wish-home-send.cjs
node tests/design/wish-wiki-mobile.cjs
node tests/design/wish-theme.cjs
node tests/design/wish-hub.cjs
node tests/design/wish-presets.cjs
node tests/design/wish-reference.cjs
node tests/design/wish-layers.cjs
node tests/design/wish-interface.cjs
node tests/design/wish-actor.cjs
node tests/design/wish-network.cjs
node tests/design/wish-shelf.cjs
node tests/design/wish-cap.cjs
node tests/design/wish-ranking.cjs
node tests/design/model-modes.cjs
node tests/design/model-drawer.cjs
node tests/design/model-motion.cjs
node tests/design/model-filter.cjs
node tests/design/radio-layout.cjs
node tests/design/chat-art.cjs
node --test tests/design/review.cjs
```

Chromium을 이미 설치했다면 환경 변수 `AD_CHROME`에 실행 파일의 절대 경로를 지정해도 된다. 제공된 시험 결과는 Node.js 24와 Chromium 138 환경에서 얻었다.

0.5.150의 추가 검사는 인물만 5턴 남은 방에서 AI 응답 이후의 원문 조회 시간 초과, 받은 결과 보관 및 재개, 중첩된 보류 2건, 1턴 한도, 이전 방의 잘못된 복구 기준, 대화 중간 삽입, 빈 목록 압축과 복원을 다룬다. `wish-review-send.cjs`에서 목록과 개별 답변이 뒤늦게 일치하는 경우와 확인 중 새 대화·입력 발생을 모의 전송으로 검사한다. `review.cjs`에서 시스템 메시지를 포함해 최근 50개 밖에 있는 교정본, 계정과 교정 대상 변경 시의 중단을 확인한다.

4.18.52의 `mobile-shortcut.cjs`는 `mobile-keyboard.cjs`의 Edge 외부 화면을 함께 사용한다. 더보기에 초점이 있을 때 키보드 높이 정보가 남거나 사라지는 두 경우에 짧은 화면과 중간 높이를 다시 보낸다. 입력창·목록·더보기 좌표, 실제로 가려지는 경우의 하단 제한, Esc, 재입력 첫 프레임과 초안을 검사한다. 입력창이 높을 때 더보기 탭과 다음 명령 탭이 분리되는지도 확인한다. 모바일 Edge 환경은 Chromium에서 흉내 낸다.

4.18.51과 0.5.169의 `mobile-shortcut.cjs`는 목록 생성·교체·검색과 더보기 위치 변경 직후 화면을 그리기 전의 좌표를 검사한다. 늦은 초점, 숨긴 메뉴, 좁은 폭, 배율과 전환 효과를 포함한다. 대화 96턴·2,304문단에서 키보드 크기 변화를 흉내 내고 Chromium의 Layout 기록으로 모바일 단독 및 위시 RP 병용 시 대화 전체의 재배치를 검사한다.

4.18.50의 `mobile-shortcut.cjs`는 단축어 탭 전환과 하단 버튼, 키보드 닫기, 목록 이동, 더보기 메뉴가 늦게 열리거나 주인이 바뀌는 경우와 다른 창 보호를 모의로 확인한다. `mobile-reading.cjs`는 메뉴가 대화를 가린 상태에서 화면 크기가 바뀐 후 원래 위치와 맨 끝 여백을, `radio-layout.cjs`는 입력창 높이가 바뀐 첫 화면의 도구 간격을 확인한다.

0.5.168의 `wish-basis-retry.cjs`는 설정·기억·인지 변경 직후와 0.5.167에 저장된 보류에서 시작한다. 홈 버튼·실제 타이머와 IndexedDB를 사용해 자동 재시도 횟수, 새 내용 반영, 생성 대기, 반복 중단, 수동 복구 및 다른 보류의 보존을 확인한다. 대화와 AI 응답은 모의 데이터이며 혼합 오류 시험에서는 서버 재시도 시각만 앞당긴다.

0.5.166의 `wish-correction-retry.cjs`는 홈 ‘다시 정리’를 눌러 주기 전후의 미처리 수·실행 묶음과 IndexedDB 기록을 대조한다. 교정 저장 중·미확인·원문 누락·목록과 상세 불일치·방 전환·저장 중단·다른 보류를 확인하며 서버와 AI 응답은 모의로 제공한다. AI 응답 후에만 발생하는 교정 충돌은 자동 재개 타이머를 켜고 기존 임시본과 재개 단계도 확인한다.

0.5.160은 `wish-held-source.cjs`에서 기억 10턴·인물 5턴 중 서사 고리 2번, 기억 범위 3번째 턴을 홈 버튼으로 재개한다. 여러 턴의 따옴표 차이, 첫 인용 불일치와 응답 형식 오류 후 중복, 올바른 재인용, 부정 변경, 다른 턴에만 일치, 답변 전환을 검사한다. `wish-recovery.cjs`에서 지정 턴의 문맥만 재전송되는지, 여러 턴의 중복 원인을 원문 없이 구별할 수 있는지 확인한다.

0.5.159는 `wish-recovery.cjs`에서 직접 재개 시 한 화자의 반복과 두 화자의 같은 발언, 다른 턴·작업 범위의 문맥 제외, 고유한 재인용과 부정문 변조, 출력이 잘린 순서에 따른 검토 횟수를 확인한다. `wish-held-source.cjs`는 홈에서 기억 10턴·인물 5턴의 일반 임시본을 재개해 인물 관계 3번째 항목의 4번째 턴 중복 인용을 재현한다. 고유한 인용으로 바로 완료, 중복 지속 시 임시본 보관과 5턴씩 두 묶음 완료, 답변 전환 시 반영 차단, 다른 턴에서만 중복될 때 기존 임시본 유지를 각각 검사한다.

0.5.158은 `wish-recovery.cjs`에서 미확정·인물 인지·사건의 잘못된 번호가 매번 바뀔 때 위치 확인으로 전환하는지, 확인 성공과 실패 후 재개에서 각각 반영·보존되는지 검사합니다. `wish-held-source.cjs`의 `driftRef`는 기억 15턴·인물 10턴에서 홈의 ‘이어서 정리·검증’을 누르고 실제 예약 경로로 검토 횟수, 복구 분량 표시, 임시본 별도 보관과 최종 처리 위치를 확인합니다. 같은 조건에서 기억만 보는 턴과 두 작업에 모두 쓰는 턴의 답변을 교체하거나, 선택이 불분명하거나 원래 답변이 유지될 때의 처리도 비교합니다. 과거 근거를 확장한 구간과 첫 복구 응답 대기 중의 답변 변경을 포함합니다.

0.5.157은 `wish-held-source.cjs`에서 인물 5턴 인용 오류 후 홈의 ‘이어서 정리·검증’을 눌러 재추출 없이 반영하는 경우와 검토 도중 답변 교체·다른 답변 선택·선택 불명·중간 대화 삽입 시 반영을 막는 경우를 확인한다. 원래 답변이 선택된 상태와 뒤에 새 대화가 붙은 경우는 기존 목표까지 반영한다. `wish-recovery.cjs`에서 서사 고리 사용 여부에 따른 검토 항목·이전 단서와 새 지적 및 이전 판정 해소에 쓰인 반복 인용·고유한 인용을 비교한다.

`wish-held-source.cjs`는 0.5.148의 위치 확인을 마친 보류 1건과 이후 대화 10턴을 재현한다. 사이트와 AI 통신은 모의 처리하며 Chromium의 실제 IndexedDB에서 기존 임시본의 별도 보관, 저장 중단 시 원상 유지, 기억·인물 처리 위치와 뒤에 쌓인 대화의 순서를 확인한다. 자동 재개 예약, 연속 클릭, 중간 실패 뒤 재시도, 원문 변경·삽입과 일시정지, 항목을 끈 경우, 새 보류도 검사한다.

`wish-recovery.cjs`는 0.5.140의 보류, 0.5.146·147에서 위치 확인을 소진한 보류와 새 보류를 가상 방에서 재현한다. 실제 정리 진입점, 검증, 항목 복원, 반영 직전 결과를 확인한다. 외부 AI 응답, 대화 읽기와 최종 반영은 모의 처리한다. 두 작업이 같은 임시 정리를 동시에 여는 시험에는 Chromium의 실제 IndexedDB를 사용한다. 같은 문구가 여러 곳에 있을 때의 보호, 원문 변경, 날짜 선택값 보존, 재접속과 일시정지 시 중복 호출 방지도 검사한다. 기억 10턴과 인물 5턴이 묶인 경우, 앞부분만 검증된 뒤 재개하는 경우, 잘못된 항목 번호와 다른 영역의 인용, 대기열 거절도 확인한다.

## 모바일 읽기와 기억 선택

- `mobile-shortcut.cjs`는 대화 70개와 단축어 100개에서 한글 조합, 결과 없음, 목록 닫기, 재진입과 편집을 확인하고 편집 전 복제와 관련 없는 창 탐색을 셉니다. 위시 RP와 함께 검색할 때 초점 유지와 긴 대화의 스타일 재계산 범위도 검사합니다.
- `mobile-wish-layout.cjs`는 두 합본을 함께 켜고 AI·자동화에서 인물로 옮겼을 때 인물 14명과 인지 정보 42건이 줄어들거나 잘리는지 확인합니다.
- `mobile-inline.cjs`는 높이만 있는 아이콘, 글 사이 아이콘, 여러 겹으로 감싼 본문 그림의 배율과 가로 넘침을 확인한다.
- `mobile-blocks.cjs`는 완성된 답변의 개별 접기와 펼치기, 복사, 재생성 시 텍스트만 바뀌는 경우의 표시와 추가 조회, 뒤늦게 바뀐 작성자와 생성 표시, 방 이동을 확인한다. 스토리방과 캐릭터방에서 INFO 접기·펼치기 뒤 새 답변 완료, 다른 카드 다시 그리기, 헤더 텍스트 교체, 새로고침, 다른 방과 재입장까지 비교한다.
- `mobile-stats.cjs`는 기존 기록에서 유료 답변 비용과 모델별 횟수를 구분하고 방을 바꾸거나 분기 전후 답변을 수정해 확인한다.
- `wish-manual.cjs`는 검색, 여러 카드 선택, 편집한 초안, 글자 수와 입력창 보호를 확인한다.
- `wish-thread-edit.cjs`는 서사 고리 일곱 종류, 편집·닫기·다시 열기·삭제 확인, 재진입, 기존 기록 보존과 저장 실패를 확인합니다.
- `wish-memory-conflict.cjs`는 현재상태·날짜기억·인물·추가 자료 편집 중 원문이나 복원 기준이 바뀔 때 저장본과 초안을 대조합니다.
- `wish-log-edits.cjs`는 날짜기억 편집, 선택 연결, 중복 방지와 실패 후 재시도를 확인합니다.
- `wish-open-threads.cjs`는 열린 약속·예정·목표만 표시되는지 확인하고 기존 기억과 전달 미리보기를 비교한다.

## 첫 전송과 응답 교정

- `wish-local-send.cjs`는 전송 준비 중 자동 점검이 대기하는 상황, 목록 반영 지연과 지연 중 분기 변경을 재현한다. 실제 소켓 발송 수와 서버 쓰기 수, 입력 복원을 확인한다.
- `wish-review-reload.cjs`는 오프라인 터치 화면에서 새로고침 없이 해당 응답이 갱신되는지 확인한다. 여러 말풍선이 쓰는 저장소와 동일한 원문의 재표시, 사용자가 직접 수정한 뒤의 표시, 교정 요청 주소와 횟수를 검사한다. 응답 조회 지연, 이미 반영된 수정안, 계정과 분기 변경, 창을 닫을 때 키보드와 입력 초점을 점검한다. 위시 RP 단독과 모바일 유틸 병용 사례를 포함한다.
- `wish-review-send.cjs`는 교정 직후 오래된 목록과 최신 목록이 서로 다른 상황, 저장 지연, 방 이동, 재생성을 재현한다. 실제 전송 수, 보충 자료 선택, 입력문 복구를 검사한다.
- `mobile-work-update.cjs`는 방 설정을 열기 전의 버전 상승, 첫 입장과 새로고침, 번호 없는 판본 차이, 작품 정보에 번호가 없을 때 방 정보로 확인, 로그인 지연, 조회 실패, 복귀와 주기 조회, 방 전환, 중복 방지, 메뉴 및 테마와 입력 포커스를 검사한다. `WORK_MIX=1 node tests/design/mobile-work-update.cjs`를 실행하면 첫 알림 검사에 위시 RP도 함께 로드한다.
- `mobile-reading.cjs`의 하단 시험은 대기 문구, 중첩된 높이, 빈 메시지, 입력창 여백을 바꾼다. 같은 방에서 생성 중인 답변의 ID가 붙는 순간, 첫 글자, 숨김 해제, 시간 표시, 스크롤 영역 교체와 빠른 스크롤도 검사한다. 브라우저의 실제 끝과 연속 프레임을 측정하고, 높이가 강제로 고정된 경우에도 하단에서 두 번 더 민 뒤 위로 돌아갈 수 있는지 검사한다.
- `mobile-reading.cjs`의 키보드 닫기 시험은 브라우저가 뒤늦게 스크롤 위치를 바꿨을 때 연속한 두 프레임의 위치와 이후 수동 스크롤을 확인한다.
- `wish-review-save.cjs`는 작은 터치 화면에서 서버 상세와 목록의 반영 시점을 다르게 설정한다. 연속 터치, 수정 응답 유실, 다른 수정본, 닫기, 이동 때 같은 교정본을 두 번 전송하는지 검사한다.
- `wish-review-topics.cjs`는 기본·사용자 지침에서 USER 대필을 끄고 켠다. 다른 이름으로 반환된 대필 제안과 근거 있는 모순이 섞인 경우를 확인한다.
- `mobile-reading.cjs`는 생성 중인 답변이 별도 요소일 때의 빈 공간과 버튼 클릭, 요소가 다른 용도로 바뀐 뒤 원래 스타일 복원을 함께 검사한다.

## 이전 버전과 비교

```sh
base=$(mktemp -d)
git archive ed3b9b8d495cac86c89f5c780e56cf214b0874d9 -- '*.user.js' | tar -x -C "$base"
AD_BASE="$base" node tests/design/release.cjs
AD_SOURCE="$base" AD_RESULT="$base/before.json" node tests/design/matrix.cjs
AD_RESULT="$base/after.json" node tests/design/matrix.cjs
```

이전 버전은 결과 JSON을 만든 뒤 독립성 검사에서 실패하는 것이 정상이다. 현재 버전의 기대 결과는 각 묶음에서 `success=28`, `spill=0`, `missed=[]`이다. `matrix.cjs m`이나 `matrix.cjs csp room`처럼 묶음을 고를 수 있다.

- `release.cjs`는 실행 문법과 버전 표기, 배포 주소, 메타데이터 일치를 확인한다. 기준 경로를 주면 버전을 제외한 헤더 전체도 비교한다.
- `fixture.cjs`는 가상의 채팅방과 GM 저장소를 만든다. 시험용 참조는 메모리에 로드한 복사본에만 추가한다.
- `matrix.cjs`는 합본의 설정 처리기, 배경의 실제 저장 함수, RP의 최종 설정 바인딩과 저장 함수를 사용한다. 시차가 있는 덮어쓰기를 재현한다. 동시에 두 쓰기가 실행되는 원자성 시험은 아니다.
- `model-modes.cjs`는 캐릭터챗과 스토리의 표시 설정 분리, 답변 아래 버튼, 더 보기로 추가되는 모델의 선택, 제목과 본문 굵기, 입력창 바깥의 라디오존데 위치를 확인한다.
- `model-drawer.cjs`는 대화 모드와 추론 설정 바로가기가 한 창에 있는 경우, 한 줄 목록의 크기와 선택 결과, 제작자 권장 표시와 현재 선택 구분, 캐릭터챗의 실제 터치 전달, 입력창 안쪽 메뉴와 CSS 앵커를 지원하지 않는 경우를 확인한다.
- `model-motion.cjs`는 추가 모델이 늦게 로드될 때 첫 화면부터 모델창의 크기와 위치가 일정한지 확인한다. 두 배경 확장과 입력창 교체 상황에서 모델 버튼, 입력창, 하단 장식과 라디오존데의 위치를 프레임마다 비교하고 창 뒤의 라디오존데가 터치를 받지 않는지 검사한다.
- `model-filter.cjs`는 조절창과 스토리의 표시 설정을 연동하고 해제할 때 목록, 숨김 적용 범위, 저장한 선택이 올바른지 확인한다.
- `radio-layout.cjs`는 가로 공간에 따른 모델 간격, 가운데 정렬, 가로 스크롤과 새로고침 버튼을 확인한다. 스토리방과 캐릭터방에서 위시 RP를 함께 켜고 입력창을 중첩하거나 이동한 뒤에도 모델 버튼과 하트가 가려지지 않는지 검사한다.
- `mobile-keyboard.cjs`는 Edge에서 입력창에 커서가 남은 채 새 터치 없이 키보드를 다시 열 때 여백과 읽던 위치를 확인합니다. 엔터와 백스페이스로 줄 수가 바뀔 때 입력창 하단 위치와 대화 전체를 읽는 횟수를 검사합니다. 자판 높이 변경, 전송 버튼 쪽 잘림, 첫 위치 요청 누락과 닫힘 복원도 검사합니다. 빈 입력창은 터치 전과 키보드 닫힘 중 커서가 이동한 경우, 소수점으로 전달된 화면 높이의 경계와 그 바깥을 비교합니다.
- `mobile-room-button.cjs`는 상단바 로고와 검색 위치, 접힌 방 설정 버튼 호출, 위치 네 가지와 기존 설정 이전, 상단바 교체 및 다른 버튼과의 겹침 여부를 확인합니다. 방 설정 버튼 하나만 있는 화면, 작은 아이콘 메뉴, 늦게 나타나는 방 제목 줄에서 접기 전후의 대화 위치와 두 메뉴의 독립 동작도 확인합니다.
- `mobile-room-overlay.cjs`는 스토리·캐릭터 채팅에서 방 설정 패널의 터치 영역, 라존데와 손잡이 복귀, 키보드가 열린 상태에서 초안 보존을 확인합니다.
- `mobile-scroll.cjs`는 투명한 입력창을 포함한 대화 목록에서 마지막 줄 여백, 입력창 높이 변경과 직접 스크롤한 위치를 확인합니다.
- `mobile-reading.cjs`는 마지막 답변의 빈 공간, 키보드를 닫으면서 달라진 주소창 높이, 생성 중·완료 후의 강제 스크롤과 직접 터치한 위치를 확인합니다.
- `mobile-reading.cjs`의 실시간 읽기 검사는 일반·역방향 목록에서 새 문장이 아래에 연달아 붙을 때 같은 줄의 화면 좌표를 측정합니다. 정지 상태, 손가락과 동시에 새 줄이 추가될 때, 손을 뗀 뒤, 높이 축소와 재확장, 생성 종료를 검사합니다. 브라우저 터치 입력과 생성 이벤트를 함께 보내는 검사, 대화 접기 기준을 넘는 순간, 휠 이동 직후의 자동 이동과 End 키도 포함합니다. 스크롤 알림이 225밀리초 지연된 상황과 생성 종료 4.3초 뒤 사이트가 맨 아래로 이동하는 상황도 재현합니다.
- `mobile-reading.cjs`의 생성 중 읽기 검사는 아직 메시지 ID가 없는 마크다운·일반 문단과 터치 대상에서 제외된 답변을 위아래로 읽고 놓았을 때의 이동량을 잽니다. 아래쪽 글 추가, 강제 하단 이동, 위쪽 이미지 확대, ID 할당을 차례로 검사합니다. 대기 칸이 고정 높이이거나 스크롤을 허용해도 브라우저의 실제 끝에서 여백이 늘지 않는지, 같은 칸이 답변·버튼이나 별도 정보창으로 바뀌면 정상적으로 동작하는지도 확인합니다.
- `mobile-reading.cjs`의 대화 중간 스크롤 검사는 손가락 위치보다 일찍 도착한 스크롤, 정지 후 재개, 방향 전환과 관성을 시험합니다. 일반·역방향 목록에서 매 단계의 위치와 스크립트가 위치를 쓰는 횟수를 검사하고 브라우저 터치로도 확인합니다.
- `mobile-reading.cjs`의 느린 읽기 검사는 일반·역방향 목록에 손가락 이동과 사이트의 하단 이동을 겹쳐 보냅니다. 손을 멈춘 순간, 떼는 순간, 같은 프레임의 답변 확장, 지연된 여백, 빠른 쓸기, 정보창 안쪽과 끝의 터치도 확인합니다.
- `mobile-reading.cjs`의 연속 스크롤 검사는 일반·역방향 목록에서 답변 생성 중 하단까지 밀 때 스크롤 위치가 앞뒤로 튀는지 검사합니다.
- `mobile-session.cjs`는 로그인 준비 중 조회 대기, 계정 변경과 입력창 교체, 전송 확인이 지연되는 초안을 모의 환경에서 확인합니다.
- `wish-auth.cjs`는 로그인 정보 만료와 교체, 접근 거절 이후 다른 경로나 인코딩으로 다시 요청하는지 확인합니다.
- `mobile-reading.cjs`는 모바일에서 답변 수정 중 본문과 여백을 번갈아 스크롤할 때 하단 버튼 도달 여부, 키보드를 닫은 뒤의 실제 스크롤 한계, 대기 표시 앞뒤 여백, 응답이 늦어졌을 때의 읽기 위치도 검사합니다.
- `wish-home-index.cjs`는 인물 약칭·시간선·분기·비공개 인지·고정 해제를 검사합니다. `wish-home-ui.cjs`는 320px 두 테마의 카드 편집과 저장을, `wish-home-send.cjs`는 관리창을 열지 않은 스토리와 캐릭터 채팅의 첫 전송을 확인합니다. 새 지침을 기본 프리셋에 꺼짐으로 보관한 뒤 기존 지침과 함께 미리보기·모의 서버 원문·전송 직전 본문에 각각 한 번 들어가는지, 진행 규칙 전체를 끄면 두 지침 모두 제외되는지 확인합니다.
- `wish-residence.cjs`는 상태창 인물별 거주지 검색, 본문과 별도 교정, 방문·이사·동명이인·다른 시간선 등 잘못 고칠 수 있는 경우를 확인합니다.
- `mobile-draft.cjs`는 Chromium 한글 조합으로 일반 입력창과 서식 입력창의 교체 직후 연속 타이핑, 의도적 삭제, 기존 공백과 문장 보존, 전송 확인 전후, 방 이동 직후 초안 분리와 글자 수 변경 시 이전 답변 배지의 스타일 재계산 여부를 검사합니다.
- `wish-keyboard.cjs`는 두 스크립트의 단독·동시 실행에서 매니저 열기와 Tab·Esc의 초점 범위, 지연된 키보드 신호, 창 내부 입력과 채팅 복귀를 검사합니다.
- `wish-typing.cjs`는 입력 중 불필요한 갱신과 실제 답변 수신을 구분하고, 전송 실패 시 편집기와 조합 중인 초안을 보호하는지 확인합니다.
- `mobile-review.cjs`는 상단 손잡이의 탭과 드래그, 모델별 선택, 라존데, 폴드 화면 전환, 로어 설정, 선택 교정 예외와 두 배경 확장의 추가 테마 44개를 모의 화면에서 확인한다.
- `chat-art.cjs`는 두 배경 확장과 라이트·다크 모드에서 추가 테마 44개의 실제 그림을 불러옵니다. 한 답변의 말풍선 세 개마다 위아래 장식이 함께 붙고 첫 말풍선에만 그림이 나타나는지 확인합니다. 짧은 답변, 지문, 첫 대사 숨김·편집·삭제, 테마 변경, 하단 장식 켜기·끄기와 새로고침 후 설정 유지도 검사합니다.
- `behavior.cjs`는 편집 초안, 스토리 전환, 출석 표시, 색상·슬라이더 입력, 두 배경의 실행 순서, 저장 한도, 복원과 수동 재시도 시각 등을 확인한다.
- `review.cjs`는 배포 코드에서 가져온 검수 함수에 모의 저장소, 시계, 서버를 연결한다. 실제 메시지를 수정하지 않고 교정 전후의 오류와 중복 전송 여부를 검사한다.

위시 RP 화면 회귀 검사는 다섯 가지다.

- `wish-presets.cjs`는 지침·캐릭터 프리셋의 기존 저장본, 현재 방에서 불러오기, 저장만 하기, 방 적용 확인과 취소, 방 전환을 검사한다. 지침이 8개씩 있고 같은 ID의 내용이 다른 경우, 새 지침 취소와 주입 해제, 방 저장 실패 후 재시도, 연속 저장과 분기 이동도 확인한다. 새 지침 자동 보관과 기존 지침 한 건 추가, 새 방 초기값, 중복과 같은 이름 덮어쓰기, 다른 탭 수정, 저장 오류와 수량 한도를 검사한다.
- `wish-reference.cjs`는 실제 브라우저의 모의 방에서 물품 카드 저장·검색·종류 변경·방 재방문 결과를 IndexedDB와 대조한다.
- `wish-layers.cjs`는 빠른 메뉴, 교정·검토창, 자료·요약 편집창을 겹쳐 열고 키보드와 터치로 닫은 뒤 초점과 입력을 확인한다.
- `wish-actor.cjs`는 인물 14명과 정보 42개를 넣고 인물별 편집, 개명과 별칭 중복, 초안 보존, 원본 저장과 취소, 방 전환을 확인한다.
- `wish-interface.cjs`는 320·390·430·768px의 메인 메뉴, 15개 상세 도구, 수동 인물 기록과 지침 편집, 방·분기별 초안, 뒤로 가기와 스크롤을 검사한다. 캐릭터방에는 모바일 유틸도 함께 띄운다.

[전체 실측 결과](../../docs/design/matrix.md)

유저노트 검사는 키보드가 뜨면 보이는 영역만 줄어드는 경우와 창 전체가 줄어드는 경우를 각각 재현합니다. 입력칸이 실제로 보이는 높이, 커서·선택 위치, 모델별 저장과 복귀, 2,000자 확장, 가로 화면, 편집 요소 재생성, 확대 해제와 요약메모리 분리를 검사합니다. NOTE_MIX=1은 위시 RP도 함께 실행합니다.
