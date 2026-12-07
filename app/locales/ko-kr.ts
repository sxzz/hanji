import type { zhCN } from './zh-cn.ts'

export const koKR: typeof zhCN = {
  meta: {
    title: '漢智',
    name: 'Hanji',
    slogan: '한 글자 사이로, 다섯 지역의 자형을 비추다',
    description:
      'Hanji(漢智)는 한 글자를 나란히 놓고 겹쳐 중국 대륙·홍콩·대만·일본·한국의 자형 차이를 비교하는 도구입니다. Unicode 코드 포인트, 획수, 글자 빈도, 독음, 자표 수록 여부와 필순도 확인할 수 있습니다.',
    charDescription:
      '“{char}”의 중국 대륙·홍콩·대만·일본·한국 자형, Unicode 코드 포인트, 획수, 글자 빈도, 독음, 자표 수록 여부와 필순을 비교합니다. 지역별 표기: {forms}.',
    charForm: '{region} “{char}”({codePoint})',
    charImageAlt: '{char}의 중국 대륙·홍콩·대만·일본 자형 겹침 인쇄',
  },
  common: {
    labeled: '{label}: {value}',
  },
  region: {
    cn: { short: '중', full: '중국 대륙' },
    hk: { short: '홍', full: '홍콩' },
    tw: { short: '대', full: '대만' },
    jp: { short: '일', full: '일본' },
    kr: { short: '한', full: '한국' },
    old: {
      short: '구',
      full: '일본 구자체',
      description:
        '‘구’는 일본에서 신자체가 정해지기 전에 쓰이던 전통 한자 자형인 구자체를 뜻합니다.',
      wikipedia: '위키백과에서 구자체 알아보기',
    },
  },
  hero: {
    title: '하나의 한자, {n} 가지 자형',
    same: '{regions} 자형이 모두 같습니다.',
    allDiffer: '{regions} 자형이 모두 다릅니다.',
    mixed: '{parts}.',
    share: '{regions}이(가) 같고',
    only: '{region}만 다릅니다',
    rest: '{regions}이(가) 각각 다릅니다',
    join: ', ',
    split: '나눠 보기',
    merge: '겹쳐 보기',
    field: '비교할 한자',
    fieldHint: '한자를 클릭해 원하는 한자 입력',
    fieldHintTouch: '한자를 탭해 원하는 한자 입력',
    missing: '‘{char}’는 목록에 없습니다',
    detail: '자세히 보기',
  },
  nav: {
    about: '앱 소개',
    github: 'GitHub 저장소',
    theme: '밝은/어두운 테마 전환',
    back: '한자표로 돌아가기',
    options: '표시 설정',
    logoMenu: '로고 메뉴',
    logoMenuHint: '마우스 오른쪽 버튼으로 로고 메뉴 열기',
    copyLogo: '로고 복사',
    copyingLogo: '복사 중…',
    logoCopied: '로고를 복사했습니다',
    copyLogoFailed: '복사하지 못했습니다',
    logoFormat: '벡터 SVG',
    downloadLogo: 'SVG 다운로드',
    brandCopyright: '저작권 및 크레딧',
  },
  error: {
    notFoundTitle: '이 페이지는 한자표에 없습니다',
    notFoundDescription: '링크가 바뀌었거나 주소가 잘못되었을 수 있습니다.',
    genericTitle: '이 페이지를 지금 열 수 없습니다',
    home: '한자표로 돌아가기',
    back: '이전 페이지로',
    reload: '다시 불러오기',
  },
  options: {
    title: '표시 설정',
    language: '인터페이스 언어',
    flags: '지역을 국기로 표시',
    outline: '겹쳐 보기에서 윤곽선 사용',
    outlineHint: '복잡한 글자의 겹침을 더 쉽게 구분할 수 있습니다.',
    columns: '비교 범위',
    columnsLast: '지역을 하나 이상 선택해야 합니다.',
  },
  style: {
    label: '글꼴',
    sans: '고',
    serif: '명',
    sansFull: '고딕체',
    serifFull: '명조체',
  },
  filter: {
    dimension: '비교 기준',
    glyph: '자형',
    cp: '코드 포인트',
    glyphHint:
      '인쇄 자형을 기준으로 비교합니다. 다섯 지역이 같은 코드 포인트를 사용해도 자형이 다르면 서로 다른 것으로 봅니다.',
    cpHint:
      'Unicode 코드 포인트만 비교합니다. ‘骨’처럼 코드 포인트는 같지만 자형이 다른 한자도 같은 것으로 봅니다.',
    search: '검색',
    searchPlaceholder: '한자 / 독음 / U+9AA8',
    strokes: '획수',
    strokeMin: '최소 획수',
    strokeMax: '최대 획수',
    common: '상용 지역',
    pattern: '차이 패턴',
    tier: '수록 등급',
    variety: '{n} 가지 자형',
    identical: '{n} 개 지역에서 같은 자형',
    clear: '필터 지우기',
    more: '필터',
    moreActive: '필터, {n}개 적용됨',
    matched: '{n}자',
    patternHint:
      '색 막대를 가리키거나 선택하면 같은 자형을 쓰는 지역이 표시됩니다',
  },
  sort: {
    label: '정렬',
    strokes: '획수',
    cp: '코드 포인트',
    freq: '글자 빈도',
    freqRegion: '글자 빈도 지역',
    asc: '오름차순',
    desc: '내림차순',
  },
  table: {
    skip: '표로 건너뛰기',
    scroll: '한자표, 좌우로 스크롤 가능',
    old: '구',
    empty:
      '조건에 맞는 한자가 없습니다. 획수 범위를 넓히거나 다른 차이 패턴을 선택해 보세요.',
    page: '{total}페이지 중 {page}페이지',
    prev: '이전 페이지',
    next: '다음 페이지',
    first: '첫 페이지',
    last: '마지막 페이지',
    pageInput: '페이지 번호',
    perPage: '페이지당',
    showAll: '{n}자 모두 보기',
    paginate: '페이지로 나누어 보기',
  },
  char: {
    compare: '자형 비교',
    overprint: '겹쳐 보기',
    overprintInclude: '겹쳐 보기에 {regions} 포함',
    codePoint: 'Unicode 코드 포인트',
    strokes: '획수',
    freq: '글자 빈도',
    reading: '독음',
    mandarin: '표준 중국어',
    cantonese: '광둥어',
    playCantonese: '광둥어 독음 {reading} 재생',
    on: '일본어 음독',
    kun: '일본어 훈독',
    korean: '한국 한자음',
    listed: '수록',
    variety: '{n}가지 자형',
    identical: '자형이 같음',
    onePicked: '열을 하나만 선택해 비교할 대상이 없습니다',
    also: '관련 항목',
    alsoOut: '{region}에서 쓰는 ‘{char}’는 별도 항목이 있습니다',
    alsoIn: '‘{char}’의 {region} 자형이기도 합니다',
    alsoUncertain: '‘{char}’의 {region} 대응 관계는 아직 확인되지 않았습니다',
    glossed: '괄호 병기 이체자',
    unlistedFallback: '미수록 · 참고 자형 표시',
    strokeOrder: '필순',
    strokePlay: '재생',
    strokePause: '일시 정지',
    strokeReplay: '다시 재생',
    strokePrevious: '이전 획',
    strokeNext: '다음 획',
    strokeSpeed: '속도',
    strokeProgress: '{total}획 중 {current}획',
    strokeDiagram: '‘{char}’의 필순 애니메이션, 총 {total}획',
    strokeSteps: '‘{char}’의 필순 단계 그림, 총 {total}획',
    strokeLoading: '필순을 불러오는 중…',
    strokeError: '필순을 불러오지 못했습니다.',
    strokeRetry: '다시 시도',
    strokeSource: '획 데이터',
    dict: '외부 사전',
    dictLookup: '{dict}에서 「{char}」 찾기',
    tier: {
      cn: { 1: '1급 한자', 2: '2급 한자', 3: '3급 한자' },
      tw: { 1: '상용 국자', 2: '차상용 국자' },
      hk: { 1: '상용자' },
      jp: { 1: '상용한자', 2: '교육한자' },
      kr: { 1: '한문 교육용 기초 한자' },
    },
  },
  about: {
    title: '앱 소개',
    buildLabel: '빌드',
    nameTitle: '이름의 유래',
    name1:
      '“Hanji”는 지역별 한자의 이름과 각각 알파벳 한 글자씩 다릅니다. 중국어 병음 hanzi와는 j/z, 일본어 kanji와는 h/k, 한국어 hanja와는 i/a가 다릅니다. 같은 것이라도 지역마다 조금씩 달라진다는 점이 바로 이 앱의 주제입니다.',
    name2:
      '또한 Hanji는 민난어에서 ‘한자(漢字)’를 실제로 읽는 말인 hàn-jī이기도 합니다. 즉 새로 만든 말이 아니라 또 다른 지역에서 쓰는 이름입니다. 중국어 이름 ‘漢智’도 이 발음에서 따왔습니다.',
    methodTitle: '자형 차이를 판정하는 방법',
    scopeTitle: '수록 범위',
    sourcesTitle: '데이터 출처',
    limitTitle: '이 데이터의 한계',
    noticeTitle: '유의 사항',
    thanksTitle: '감사의 말',
    dataTitle: '데이터 이용',
    licenseTitle: '라이선스와 이름',
    brandAssetsTitle: '로고 및 브랜드 자료',
    use: '용도',
    source: '출처',
    license: '라이선스',
    method1:
      '판정에는 Adobe Source Han Sans와 Source Han Serif를 사용하고, 화면에는 이들과 같은 소스로 제작된 Noto Sans CJK와 Noto Serif CJK로 결과를 표시합니다. 각 글꼴은 중국 대륙·홍콩·대만·일본·한국 다섯 지역이 하나의 자형 풀을 공유하고, 지역별로 ‘Unicode 코드 포인트 → 자형 번호(CID)’ 매핑을 제공합니다. 두 지역이 같은 CID에 매핑되면 같은 자형으로 판정합니다.',
    method2:
      '최종 판정은 고딕체와 명조체 결과의 합집합을 사용합니다. 둘 중 하나라도 두 지역을 같은 자형으로 표현하면 이 앱에서는 같은 자형으로 처리합니다. 이렇게 하면 한 글꼴에서만 나타나는 디자인 세부 차이를 제외할 수 있습니다. 예를 들어 Source Han Sans는 일본 상용한자의 약 5분의 1에 독자 자형을 제공하지만, 그중 약 200자는 Source Han Serif에서 구분되지 않습니다. ‘了’, ‘人’, ‘子’, ‘水’, ‘金’ 등이 여기에 해당하며, 이 앱은 이런 차이를 지역 규범의 차이로 보지 않습니다.',
    method3:
      '페이지는 이 판정에 따라 칸을 다시 묶습니다. 같은 자형으로 판정된 칸은 같은 그룹 내 한 지역의 Noto 글꼴을 공통으로 사용하므로 화면에서도 실제로 같은 윤곽으로 표시됩니다. 대신 특정 지역판에만 있는 작은 차이가 위 규칙에서 제외되면 그 차이는 표시되지 않습니다.',
    scope1:
      '중국 대륙의 《통용규범한자표》(通用規範漢字表, 2013), 대만의 《상용국자표준자체표》(常用國字標準字體表, 1982), 홍콩의 《상용자자형표》(常用字字形表), 일본의 《상용한자표》(常用漢字表, 2010), 한국의 《한문교육용기초한자》(漢文教育用基礎漢字, 2000) 다섯 목록의 합집합을 수록합니다. 간체자와 번체자, 일본 신자체와 구자체처럼 코드 포인트가 다른 대응 글자는 한 행으로 합쳐 총 {rows}행입니다. 한국어 화면에서는 한국 열이 기본적으로 표시되며 표시 설정에서 끈 수 있습니다.',
    scope2:
      '이 가운데 {identical}행은 다섯 지역의 자형이 완전히 같고, {allDiffer}행은 다섯 지역이 모두 다릅니다. 자형이 같은 한자도 수록합니다. 이 앱은 다섯 지역의 한자표이며, 자형 차이는 여러 비교 기준 중 하나일 뿐입니다.',
    scope3:
      '대만의 《차상용국자표》(次常用國字表)는 기존 행의 2급 수록 상태와 후보만 보완하며 새 행을 만들지는 않습니다. 6,343개의 주 항목 가운데 이 표에만 있는 3,599개 항목은 제품 수록 범위에서 명시적으로 제외합니다.',
    limitPrint:
      '이 앱은 범용 고딕체·명조체의 인쇄 자형만 다루며, 손글씨 관습이나 교과서체의 본보기 자형은 다루지 않습니다. 일본어 교과서체는 주로 일본어 교육용으로 설계되었으며, 중국 대륙·홍콩·대만·한국과 같은 자형 풀을 공유하는 공식 지역판이 없습니다. 보기에 비슷해도 출처가 다른 글꼴을 섞으면 지역 차이와 글꼴 자체의 디자인 차이를 구분할 수 없으므로, 이 앱은 다섯 지역판을 함께 제공하는 동일 계열만 비교할 수 있습니다.',
    limit1:
      '여기서 측정하는 것은 Source Han 계열의 지역별 자형 디자인이지 각 지역의 표준 자체가 아닙니다. 그래도 정확도가 높은 대리 지표입니다. Adobe의 지역별 자형이 각각 중국 대륙의 《인쇄통용한자자형표》(印刷通用漢字字形表), 대만 교육부의 《국자표준자체》(國字標準字體), 홍콩 교육국의 《상용자자형표》(常用字字形表), 일본의 JIS X 0208/0213(JIS2004 자형), 한국의 KS X 1001/1002를 바탕으로 하기 때문입니다.',
    limit2:
      'Source Han의 홍콩용 자형은 지원 범위가 완전하지 않아 ‘홍콩만 다름’ 패턴이 실제보다 적게 집계될 수 있습니다.',
    limit3:
      '사이트 전체의 지역별 획수는 먼저 필순 데이터의 실제 획수를 사용합니다. 홍콩은 필순 기능과 같은 동일 자형 관계에 따라 대만, 중국 대륙, 일본, 한국 순으로 데이터를 재사용합니다. 필순 데이터가 없으면 Unihan의 kAlternateTotalStrokes, 일본의 kRSAdobe_Japan1_6, kTotalStrokes 순으로 대체합니다.',
    limit4:
      '한자표 필터·정렬과 상세 페이지는 같은 결과를 사용합니다. 예를 들어 ‘以’는 중국 대륙에서 4획, 홍콩·대만·일본·한국에서 5획입니다.',
    limit5:
      'OpenCC와 각 지역의 규범 한자표가 충돌하면 규범 한자표를 우선합니다. OpenCC의 이체자 표에는 ‘같은 글자의 다른 자형’과 ‘한 글자가 다른 글자를 대신하는 관계’가 섞여 있습니다. 어느 지역의 한자표가 두 글자를 별도로 수록하면 합치지 않습니다. 근거를 제공하는 지역이 하나뿐이고 후보가 다른 글자 그룹에도 속한다면 보수적으로 분리하고, 상세 페이지에서 양방향 ‘관계 미확인’ 링크로 알립니다.',
    limit6:
      '각 지역 칸은 한자표의 주 항목, 괄호 병기 이체자, 미수록 시 대체 표시를 구분합니다. 미수록 칸에도 전승된 참고 자형을 표시합니다. 명확한 대응 코드 포인트가 Noto에 없더라도 그 코드 포인트를 유지하고 Plangothic P1(고딕체)과 WenJin Mincho P2(명조체)의 프로젝트 내장 서브셋으로 보완합니다. 이 보충 자형은 지역 차이 판정에는 사용하지 않습니다.',
    notice1:
      '이 앱은 공개 자료를 바탕으로 만든 자형 비교 도구이며, 각 지역의 규범·사전·교육 자료 자체가 아닙니다. 화면에 나타나는 내용은 이 앱이 채택한 데이터와 자동 규칙으로 얻은 결과이므로, 특정 한자가 해당 지역에서 유일한 ‘올바른’ 형태라고 단정할 수 없습니다.',
    notice2:
      '지역별 규범은 적용 범위와 정의가 완전히 같지 않고, 글꼴도 규범을 구현한 하나의 디자인에 불과합니다. 이 앱은 여러 출처의 데이터를 정리·변환·통합하고, 미수록 항목에는 참고 자형을 보충합니다. 이러한 과정은 모두 기술적 판단이며 단순화·누락·오류를 완전히 피할 수 없습니다.',
    notice3:
      '페이지의 ‘같은 자형’ 또는 ‘다른 자형’ 표시는 위 자료·글꼴·규칙의 범위 안에서만 성립합니다. 지역의 나열과 그룹화는 비교를 편리하게 하기 위한 것으로, 우열이나 특정한 입장을 나타내지 않습니다. 공식적인 용도에는 원래 규범이나 사전을 참고하세요.',
    notice4:
      '한자는 수가 방대해 오류를 완전히 피하기 어렵습니다. 데이터 오류를 발견하면 {issues}로 알려 주세요.',
    data1:
      '이 앱의 한자표 데이터는 JSON 형식으로 공개하며 CORS 교차 출처 접근을 허용합니다. 아래 라이선스와 제3자 조건을 준수하면 fetch, XHR, 직접 링크 등으로 자유롭게 이용할 수 있습니다:',
    licenseCode:
      '이 프로젝트의 소스 코드, UI 구현, 프로젝트 고유 문서는 {mit} 라이선스로 제공합니다. 전체 적용 범위와 이름 사용 규칙은 {licenseFile}을 참고하세요.',
    licenseData:
      '별도로 표시한 경우를 제외하고 Hanji가 독자적으로 작성한 데이터베이스 구조, 데이터 선택·배열, 고유 메타데이터는 {cc} 라이선스로 제공합니다.',
    licenseThirdParty:
      '제3자 데이터와 그 파생 필드, 글꼴, 필순 데이터에는 아래에 나열한 각 라이선스가 계속 적용됩니다. Hanji 라이선스는 이 프로젝트가 재허가할 권리가 없는 내용을 포함하지 않습니다.',
    licenseBrand:
      '‘漢智’, ‘Hanji’, 공식 Logo와 브랜드 식별 요소는 위 라이선스에 포함되지 않습니다. 허가 없이 공개하는 수정판, 포크, 독립 배포판은 이를 프로젝트·제품·웹사이트·앱의 이름이나 브랜드로 사용할 수 없습니다. ‘漢智를 기반으로 개발’처럼 사실을 알리는 표현은 가능하지만, 공식 버전이거나 공식 인증을 받았다고 암시해서는 안 됩니다.',
    brandAssets:
      '‘漢智’, ‘Hanji’의 공식 로고, 워드마크, 아이콘 및 기타 브랜드 자료에 관한 저작권과 관련 권리는 모두 유보되며 MIT 및 CC BY 4.0 라이선스 대상이 아닙니다. 비상업적 오픈 소스 프로젝트, 리소스 목록, 커뮤니티 글과 기타 일반적인 기술 콘텐츠에서 다른 오픈 소스 기술 로고와 나란히 표시하는 등의 용도로 사용할 수 있습니다. Hanji 공식 프로젝트를 사실대로 소개하거나 링크하는 데도 사용할 수 있습니다. 상업적 이용, Hanji를 복제·모방한 프로젝트, 또는 Hanji 공식 버전이나 공식 승인을 받은 것으로 오인될 수 있는 프로젝트·제품·웹사이트·앱에서의 이용은 금지합니다. 로고는 {designer}가 디자인했습니다. 이에 감사드립니다.',
    thanks:
      'OpenCC, Unicode Unihan, zispace/hanzi-chars, Jun Da, words.hk, 국가교육연구원, scriptin/kanji-frequency, Adobe Source Han, Noto CJK, Plangothic, WenJin Mincho 유지 관리자 여러분께 감사드립니다. 한 글자씩 비교할 수 있는 {tofu}는 이 프로젝트에 앞서 같은 방식으로 Noto 계열을 사용해 지역별 자형을 구분한 도구입니다. 또한 이 프로젝트의 로고를 디자인한 {innei}님과 로고 탐구 및 지원에 도움을 준 {oliver}님, {antfu}님께 감사드립니다.',
  },
  pwa: {
    description: '설치하면 한자표·자형·필순을 오프라인에서도 볼 수 있습니다.',
    install: '漢智 설치',
  },
  footer: {
    sources: '데이터 출처',
    detail: '자세한 설명과 감사의 말',
  },
}
