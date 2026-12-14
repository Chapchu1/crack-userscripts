# Crack Userscripts by chu

Tampermonkey에서 바로 설치하고 GitHub를 통해 자동 업데이트할 수 있도록 정리한 userscript 모음입니다.

## 설치

아래 링크를 모바일 브라우저에서 열면 Tampermonkey 설치 화면으로 연결됩니다.

| 스크립트 | 버전 | 설치 |
|---|---:|---|
| Crack Mobile Utility · 모바일 유틸 | 4.16.4 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/crack-mobile-utility.user.js) |
| Wish RP Suite · 위시 RP 매니저 | 0.5.129 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/wish-rp-suite.user.js) |
| Crack TXT → ChatGPT 전송기 (모바일) | 1.3.3 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/crack-txt-chatgpt-mobile.user.js) |
| ✨ Crack Muse Writer (AI 답변 커스텀) | 5.2.18 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/crack-muse-writer.user.js) |
| Crack Profile Box (크랙 프로필 박스) | 1.2.3 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/crack-profile-box.user.js) |
| Crack CSP · 생성 이미지 배경 | 4.3.48 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/crack-theme-background.user.js) |
| Crack Custom Room · 내 이미지 배경 | 4.3.10 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/crack-custom-room-background.user.js) |

배경·테마 스크립트는 사용하는 배경 방식에 맞는 하나를 선택하세요. 기본 테마 36개와 추가 테마 44개를 제공하며, 캐릭터 장식과 채팅창 이미지는 자동으로 불러옵니다. 이미지 ZIP을 따로 설치할 필요가 없습니다. [테마 설치 안내](THEMES-INSTALL.md)

## 2026년 12월 14일 배경 테마 업데이트

추가 테마 44개 모두 한 답변의 **첫 말풍선에는 캐릭터 그림과 위아래 장식이 함께** 나옵니다. 이어지는 말풍선에는 모서리 장식과 하단 무늬만 표시됩니다. **테마 → 채팅 꾸미기 → 대화형 하단 장식**에서 하단 무늬와 아래쪽 모서리 장식을 끌 수 있습니다. [말풍선 세 개로 나뉜 답변 미리보기](THEMES-INSTALL.md#대화형-말풍선-꾸미기)

## 2026년 12월 14일 모바일 유틸과 위시 RP 업데이트

- 위시 RP에서 자동 정리가 끝나면 **자동정리 완료**, 직접 실행한 정리가 끝나면 **정리 완료**가 짧게 표시됩니다. 주의할 내용이 있으면 **자동정리 완료 · 주의 1건**처럼 건수만 덧붙입니다. 자세한 내용은 **설정 → 실패·주의 기록**에서 확인할 수 있습니다.
- 위시 RP는 메시지 전송이나 답변 재생성 때 주입이 길어지면 사유와 예상 시간을 반투명 알림으로 한 번만 보여 줍니다. 정리 보류 중에는 확인 문구가 뜨고, 실제 오류는 별도로 알려 줍니다.
- 모바일 유틸의 **모델** 탭에서 **스토리 · 표시할 모델**과 **캐릭터챗 · 표시할 모델**을 따로 고를 수 있습니다. 캐릭터챗의 Pro와 Basic은 처음부터 목록에 있습니다.
- **모델 빠른 선택 · 추론창 테마**를 켜면 아이콘과 모델명이 한 줄에 표시됩니다. 스토리 창은 너비 114px, 한 줄 높이 31px입니다. 제작자 권장 모델이 보이면 너비가 128px로 늘어나고 이름 옆에 금색 **권장** 표시가 붙습니다. 현재 선택한 모델은 배경색으로 구분합니다. 여섯 개를 넘으면 위아래로 스크롤할 수 있습니다. 이 설정을 끄면 가격과 설명, 편집 메뉴가 있는 원래 창이 열립니다.
- 모델을 고르는 동안 입력창이 아래로 움직이지 않도록 두 배경 테마의 입력창 여백과 그림을 유지합니다. 모바일 유틸과 사용 중인 배경 스크립트를 함께 업데이트하세요.
- **답변 길이 · 생각 조절 → 모델 숨김 연동**을 켜면 스토리에서 고른 목록을 그대로 사용합니다. 연동을 끄면 조절창 전용 목록과 이전 선택이 다시 나타납니다.
- 캐릭터챗의 모델 버튼은 스토리와 같은 도구 모음 첫 자리에 있습니다. Pro는 하트, Basic은 웃는 얼굴로 표시됩니다. 지원되는 브라우저에서는 이 위치에서 크랙의 원래 버튼을 직접 터치합니다.
- 캐릭터챗 AI 답변 아래의 왼쪽 첫 아이콘으로도 모델 선택창을 열 수 있습니다. 생성 모델을 확인할 수 없는 답변에는 회색 번개가 표시됩니다.
- 라디오존데는 배경을 옅게 하고 글자를 11.5px로 조정했습니다. 모델이 한 줄에 들어가면 가운데 정렬하고 간격을 넓힙니다. 화면이 좁아지면 간격을 줄인 뒤 필요할 때만 가로로 스크롤됩니다.
- 모바일 유틸과 위시 RP는 G마켓 산스의 굵은 글씨를 창 상단 제목에만 사용합니다.

## 2026년 12월 13일 업데이트

- 모바일 유틸은 다른 탭에서 바꾼 설정, 편집 중인 캡처 규칙과 스토리별 모델 숨김 선택을 보호합니다.
- 위시 RP에서 정리 주기를 바꿔도 제외한 항목과 일시정지 상태가 유지됩니다. 두 묶음을 모두 끈 상태에서는 **두 묶음 모두 켜기**로 한꺼번에 시작할 수 있습니다. 자동 검수를 꺼도 직접 요청한 검수는 계속됩니다.
- 교정이 서버에 저장된 후 휴대폰 기록 저장에 실패하면 별도 안내가 나옵니다. 완료 표시를 저장하지 못하면 현재 탭에 임시 보관하며 자동 새로고침을 보류합니다. 이 경우 탭을 닫기 전에 저장 공간을 확인하세요.
- 두 배경 스크립트는 미리보기와 확정된 값을 분리합니다. 창을 닫을 때 다른 탭에서 고른 글꼴이나 색을 이전 값으로 되돌리지 않습니다.

[기능 요구사항과 설계 분석](docs/design/crack-independence.md) · [수정 전후 행렬](docs/design/matrix.md) · [패치 계획과 검토 내역](docs/superpowers/plans/2026-12-13-crack-independence.md) · [검증 방법](tests/design/README.md)

## 처음 설정할 때

1. 기존 사용자는 같은 브라우저의 Tampermonkey 대시보드에서 업데이트를 확인하세요. 위시 RP 자료는 먼저 백업해 두세요. 기존 항목이 있는데 새 설치만 뜨면 취소하고 기존 항목을 삭제하지 마세요. 이전에 이름이 바뀐 버전을 별도로 설치했다면 같은 기능을 하는 두 항목을 동시에 실행하지 마세요.
2. 모바일 유틸은 기존 합본 및 비공식 상단바 수정판과 중복 실행하지 마세요. **채팅방** 탭에서 목록 전환을 켜고 왼쪽 메뉴를 열면 채팅 목록 옆에서 스토리와 캐릭터를 전환할 수 있어요. **화면** 탭에서 상단바를 접은 경우 위쪽 손잡이로 사이트 메뉴를, 채팅 여백으로 방 메뉴를 열 수 있어요.
3. 위시 RP의 **홈 → 자동 검수**에서 검수를 켜거나 끄세요. 수정안을 자동으로 적용할지는 **검수·적용 설정**에서 따로 골라요. **실패·주의 기록**을 열면 작업별 원인과 조치를 확인할 수 있어요.
4. 배경에는 둘 중 하나만 사용하세요. CSP는 채팅에 표시되는 생성 이미지가 있어야 그림이 나옵니다. 직접 고른 사진을 쓰려면 Custom Room에서 해당 방의 배경을 지정하세요.

모바일 유틸과 위시 RP에는 캐릭터 그림이 내장되어 있어요. 네 도구의 기본 글꼴은 강원교육모두체이며 웹폰트를 불러오지 못하면 기기의 대체 글꼴로 표시합니다. 선택 기능인 AI 상담은 사용자가 질문을 보낼 때 선택한 대화 내용을 지정한 서비스로 전송합니다.

## 자동 업데이트

기존 설치와 연결되도록 네 스크립트의 `@name`과 `@namespace`를 이전 배포본과 동일하게 유지합니다. 위시 RP의 기존 날개 표시는 Tampermonkey 식별 이름에만 남습니다.

각 스크립트의 `@downloadURL`은 이 저장소의 `main` 브랜치에 있는 `.user.js` 파일을 가리킵니다. `@updateURL`은 새 버전 확인용 주소이며, 모바일 유틸, 위시 RP와 배경·테마 스크립트는 같은 이름의 `.meta.js` 파일을 사용합니다. 새 버전을 배포할 때는 해당 파일을 교체하고 userscript 헤더의 `@version`을 이전보다 높여 주세요. Tampermonkey가 새 버전을 확인할 수 있습니다.

## 파일

- `crack-mobile-utility.user.js` / `crack-mobile-utility.meta.js`
- `wish-rp-suite.user.js` / `wish-rp-suite.meta.js`
- `crack-txt-chatgpt-mobile.user.js`
- `crack-muse-writer.user.js`
- `crack-profile-box.user.js`

- `crack-theme-background.user.js` / `crack-theme-background.meta.js`
- `crack-custom-room-background.user.js` / `crack-custom-room-background.meta.js`
- `assets/theme-images/` — 자동으로 불러오는 테마 이미지

## 주의

- 이 저장소에 API 키, 토큰, 비밀번호 같은 개인 비밀정보를 직접 적어 올리지 마세요.
- 스크립트가 외부 AI/API를 사용하는 경우 실제 요청은 사용자가 설정한 API와 해당 서비스의 정책을 따릅니다.
- 사이트 구조가 바뀌면 일부 기능이 동작하지 않을 수 있습니다.

제작자: **chu**
