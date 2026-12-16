# ⚔️ 택틱스 아레나

8인 대전 오토배틀러 (롤토체스 장르의 오리지널 게임). 설치 없이 브라우저에서 바로 플레이하세요.

## 👉 [지금 플레이하기](https://gwonsikjo.github.io/demo-generation/)

- 회원가입 없이 **닉네임만 입력하면** 바로 시작
- 🌐 **실시간 랭킹**: 지금 플레이 중인 사람들의 라운드/체력과 명예의 전당
- 접속 중인 다른 플레이어의 **실제 배치**와 대결 (사람이 부족하면 AI가 채웁니다)
- 3D 버전: [index3d.html](https://gwonsikjo.github.io/demo-generation/index3d.html)

## 주요 기능
- 8인 대전(나 + AI/실제 플레이어), 공동 유닛 풀, 이자·연승/연패 골드, 별 합성(3성은 코스트별 비선형 강화)
- 모든 플레이어 필드 관전 + 실시간 체력, 유닛 조합 자동 구매, 최적 배치, 패치 시스템 ([패치노트](PATCHNOTES.md))

## 개발
```
node tools/gen3d.js      # index.html 수정 후 index3d.html 재생성
node tools/regress.js    # 회귀 테스트
node tools/nettest.js    # 온라인(랭킹/상대 배치) 통합 테스트 (인터넷 필요)
node tools/patchnotes.js # PATCHNOTES.md 재생성
```
온라인 기능은 별도 서버 없이 공개 발행/구독 서비스(ntfy.sh)를 사용합니다. 기록은 장기간 활동이 없으면 사라질 수 있습니다.
