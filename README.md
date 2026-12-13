# Crack Userscripts by chu

Tampermonkey에서 바로 설치하고 GitHub를 통해 자동 업데이트할 수 있도록 정리한 userscript 모음입니다.

## 설치

아래 링크를 모바일 브라우저에서 열면 Tampermonkey 설치 화면으로 연결됩니다.

| 스크립트 | 버전 | 설치 |
|---|---:|---|
| Crack Mobile Utility · 모바일 유틸 | 4.13.1 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/crack-mobile-utility.user.js) |
| Wish RP Suite · 위시 RP 매니저 | 0.5.124 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/wish-rp-suite.user.js) |
| Crack TXT → ChatGPT 전송기 (모바일) | 1.3.3 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/crack-txt-chatgpt-mobile.user.js) |
| ✨ Crack Muse Writer (AI 답변 커스텀) | 5.2.18 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/crack-muse-writer.user.js) |
| Crack Profile Box (크랙 프로필 박스) | 1.2.3 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/crack-profile-box.user.js) |
| Crack CSP · 생성 이미지 배경 | 4.3.41 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/crack-theme-background.user.js) |
| Crack Custom Room · 내 이미지 배경 | 4.3.3 | [설치하기](https://raw.githubusercontent.com/Chapchu1/crack-userscripts/main/crack-custom-room-background.user.js) |

배경·테마 스크립트는 사용하는 배경 방식에 맞는 하나를 선택하세요. 총 78개 테마를 제공하며, 캐릭터 장식과 채팅창 이미지는 자동으로 불러옵니다. 이미지 ZIP을 따로 설치할 필요가 없습니다. [테마 설치 안내](THEMES-INSTALL.md)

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
