# Crack Userscripts 독립 설정과 검수 보호 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal** 네 유저스크립트에서 저장된 선택값의 독립성을 실측하고, 의도하지 않은 상호 덮어쓰기와 검수 취소를 없앤다.

**Architecture** 각 스크립트가 자신의 최신 설정을 다시 읽고 요청된 키만 덮는다. 실행 조건은 실제 사용 시 판정한다. 교정 전에는 원본을 보호하고 서버 확인 후에는 로컬 기록의 실패를 별도로 알린다.

**Tech Stack** Tampermonkey, JavaScript, localStorage, GM 저장소, Node.js, Playwright Chromium.

**Spec** [요구사항, 설계 수단, 제약](../../design/crack-independence.md)

## Global Constraints

- 기존 설치 식별자, URL, 권한, 저장 키와 형식, 방별 기록을 보존한다. 실제 계정이나 외부 API에 시험 데이터를 보내지 않는다.
- 배경 엔진 단일 실행, CSP 외관 연동, 전체 정리 정책, 방별 커서, 연표·은폐 조건과 교정 원본 검증을 유지한다.
- 기준 소스는 `ed3b9b8`이다. `AD_SOURCE`로 비교본 디렉터리를 지정한다. 기존 기능이나 데이터를 지우는 방식은 허용하지 않는다.

## Review Focus

1. 다른 탭에서 바꾼 설정과 아직 저장할 때가 아닌 캡처 초안이 섞이는가?
2. 한 배경 엔진의 첫 실행이 다른 엔진 또는 다른 프로필의 설정을 바꾸는가?
3. 정리 주기 수정 시 제외한 항목이 되살아나거나 일시정지가 풀리는가?
4. 자동 검수 중지가 수동 대기를 취소하거나 다른 방에서 대기를 재개하는가?
5. 서버 교정 성공 뒤 기록 실패를 전송 실패로 표시하거나 중복 전송하는가?

## Task 1: 기준 측정

**Files** `tests/design/fixture.cjs`, `tests/design/matrix.cjs`, `docs/design/matrix.md`

**Interfaces** `measure(kind, source)`가 실제 저장 경로를 호출한다. `AD_SOURCE`는 이전 버전의 루트다.

- [x] 실제 저장 전후를 비교하는 시험을 작성한다. `assert.equal(cell, Number(row === col))`를 모든 항목에 적용한다.
- [x] `node tests/design/matrix.cjs`를 기준본에 실행한다. 기대 결과는 네 묶음 모두 독립성 위반이다. 실패를 그대로 보존하고 기준 측정 코드를 커밋한다.

## Task 2: 모바일

**Files** `crack-mobile-utility.user.js`, `tests/design/behavior.cjs`

**Interfaces** `saveSettings(...keys)`, `setSettingFromQ(key, value)`, `cmuSyncPanelDeps`와 필터, 입력 도구의 기존 처리기.

- [x] 저장 전 초안과 기존 숨김 설정을 심는다. `assert.equal(side.inputWrapperButton, false)`와 `assert.deepEqual(saved.logCaptureRules, original)`이 이전 버전에서 실패하는 경로를 확인한다.
- [x] 모든 합본 저장 지점에서 변경한 키를 명시하고 최신 저장본과 합친다. 백업을 함께 갱신하며 편집 중 상태는 분리한다. 종속 스위치의 표시와 연동 중인 필터만 다시 계산한다.
- [x] `node tests/design/matrix.cjs m`과 `node tests/design/behavior.cjs m`의 통과를 확인하고 모바일 변경만 커밋한다.

## Task 3: 배경

**Files** `crack-theme-background.user.js`, `crack-custom-room-background.user.js`, `tests/design/behavior.cjs`

**Interfaces** 기존 `saveBackgroundSettings(patch, options)`와 `applySavedSettingsToConfig`.

- [x] 최신 저장본과 다른 메모리 값을 만들고 별도 프로필도 확인한다. `assert.equal(after.textScale, before.textScale)`가 다른 옵션 저장 시 깨지는지 재현한다.
- [x] 최신 저장본에 편집한 키만 반영한다. CSP의 프로필 단위 값과 공통값을 구분한다. 그림자 기본값의 이전 표식을 엔진마다 나누고 예전 공유 표식은 읽기만 한다.
- [x] `node tests/design/matrix.cjs csp room`과 `node tests/design/behavior.cjs bg`에서 두 실행 순서와 이전 표식 유무를 통과시킨 뒤 커밋한다.

## Task 4: 위시 RP 자동 정리

**Files** `wish-rp-suite.user.js`, `tests/design/behavior.cjs`

**Interfaces** `WUIQueueAutomationSetting(path, value)` → `WUIFlushAutomation()` → `U3.saveSettings(room, values, options)`.

- [x] `assert.equal(saved.memoryState, false)`와 `assert.equal(saved.enabled, false)`로 정리 주기 또는 묶음 변경 시 보존 실패를 재현한다.
- [x] 변경된 값만 합쳐 주기를 검증하고 `normalizeUnifiedAutomation`으로 아홉 영역을 보존한다. 공통 정책과 방별 기록을 분리하며 수동 일괄 시작은 유지한다.
- [x] `node tests/design/matrix.cjs rp`와 `node tests/design/behavior.cjs rp`를 통과시킨 후 커밋한다.

## Task 5: 위시 RP 검수

**Files** `wish-rp-suite.user.js`, `tests/design/review.cjs`

**Interfaces** `setAutoReviewEnabled(enabled)`, `clearWaitingReview`, `applyCorrection`과 기존 오류 알림.

- [x] `node tests/design/review.cjs`로 수동 대기가 사라지는 증상, 두 번째 보관 쓰기 실패가 저장 성공을 뒤집는 증상을 재현한다.
- [x] 자동 대기만 취소하고 수동 대기 중 자동 실행을 막는다. 방 전환 시 기존 중단 조건은 유지한다. 사전 보관 실패 시 전송하지 않고, 서버 확인 후 부가 작업의 예외는 별도 경고로 전환한다.
- [x] `assert.equal(patchCalls, 1)`, `assert.equal(saved.content, corrected)`, 사전 보관 실패 시 `assert.equal(patchCalls, 0)`을 통과시킨 후 커밋한다.

## Task 6: 감사와 배포

**Files** 네 `.user.js`와 짝이 되는 `.meta.js`, `README.md`, `docs/design/matrix.md`, `tests/design/`.

- [x] 이전 버전에서는 실패하고 변경 후에는 통과하는지 전체 측정과 회귀 시험을 반복한다. 별도 검토와 직접 감사를 수행한다. 측정한 행렬과 제약을 기록한다.
- [x] `node --check`로 네 파일의 문법을 확인한다. 기존 헤더와 비교해 버전 외 식별 정보가 바뀌지 않았는지 검증한다. 변경 파일만 커밋한다.
- [x] 원격 기준 커밋이 유지되는지 확인하고 한 번에 배포한다. 원격 파일 식별값과 메타데이터를 대조한다.


## 검토와 감사 결과

기준 코드를 대상으로 세 분야를 나눠 계획을 검토하고 구현 후 별도의 두 검토자가 변경 사항을 다시 확인했다. 최종 판단은 배포 코드에서 각 문제를 재현한 뒤 내렸다.

|확인한 경로|조치와 검증|
|---|---|
|모바일 합본의 직접 저장과 지연 저장|변경 키를 명시했다. 규칙 추가와 삭제, 편집 중 다른 값 저장, 백업 복구와 옛 형식 변환을 점검했다.|
|기본 모델 목록 연동|기존 `nmfSaveVis`가 이미 열린 목록을 갱신한다. 중복 호출은 추가하지 않았다. 대신 작품을 바꿀 때 감지된 모델과 숨긴 모델을 구분했다.|
|배경 창 닫기, 탭 이탈, 색 입력, 설정 초기화|변경이 확정된 값만 재시도한다. 이전 표식은 호환용으로 읽고 엔진별 표식을 사용한다.|
|밝은 화면과 어두운 화면을 번갈아 수정하는 중 저장 실패|테마를 고른 순서가 뒤집히는 현상을 재현했다. 두 모드의 실제 변경값을 나눠 재적용한다.|
|자동 정리, 수동 재시도와 복원|실제 최종 바인딩을 시험했다. 전체 선택과 각 묶음을 분리하고 기존 동시 켜기를 별도 버튼에 유지했다. 수동 재시도의 예약 시각과 복원된 설정을 보호했다.|
|교정 후 로컬 실패|검수 완료 표시 저장에 실패하면 현재 탭에 임시 보관하고 자동 새로고침을 보류한다. 이미 저장한 교정과 남은 제안의 표시 실패를 구분한다.|

배포 파일의 4개 설정 묶음에서 총 112회 저장 시험을 통과했다. 교정 관련 모의 시험은 20건을 통과했다. 테스트를 위해 실제 대화나 서버를 수정하지 않았다. [수정 전후 표와 범위](../../design/matrix.md)에 수치와 제약을 기록했다.
