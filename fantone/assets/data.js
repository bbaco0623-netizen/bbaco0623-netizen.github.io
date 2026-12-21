/* FanTone — static product data: tones, address terms, situations, curated examples,
 * 100+ fandom glossary entries, and the offline demo phrasebook. */
(function () {
  "use strict";

  var TONES = [
    {
      id: "letter", num: "01", name: "Warm fan letter", ko: "다정한 팬레터", emoji: "💌",
      desc: "Sincere & cozy, like a handwritten letter."
    },
    {
      id: "cheesy", num: "02", name: "Cheesy simp", ko: "주접 멘트", emoji: "🫠",
      desc: "Over-the-top playful praise, just for fun."
    },
    {
      id: "comment", num: "03", name: "Short comment", ko: "위버스·버블 댓글", emoji: "💬",
      desc: "One-liner for Weverse / Bubble."
    }
  ];

  var ADDRESSES = [
    { id: "oppa", label: "오빠", sub: "Oppa", emoji: "🧸" },
    { id: "unnie", label: "언니", sub: "Unnie", emoji: "🎀" },
    { id: "hyung", label: "형", sub: "Hyung", emoji: "🧢" },
    { id: "nuna", label: "누나", sub: "Nuna", emoji: "🌙" },
    { id: "name", label: "Name + 님", sub: "이름 + 님", emoji: "✍️" },
    { id: "none", label: "No title", sub: "호칭 없이", emoji: "🚫" }
  ];

  var SITUATIONS = [
    { id: "anytime", label: "Just because", ko: "그냥", emoji: "🩷" },
    { id: "birthday", label: "Birthday", ko: "생일", emoji: "🎂" },
    { id: "comeback", label: "Comeback", ko: "컴백", emoji: "🎉" },
    { id: "thanks", label: "Thank you", ko: "감사", emoji: "🥹" },
    { id: "fansign", label: "Fan signing", ko: "팬싸", emoji: "✍️" },
    { id: "after_show", label: "After a show", ko: "방송 후", emoji: "🎤" }
  ];

  var SITUATION_BASE = {
    anytime:    { emoji: "🩷", polite: "오늘도 응원해요", casual: "오늘도 응원해" },
    birthday:   { emoji: "🎂", polite: "생일 축하해요", casual: "생일 축하해" },
    comeback:   { emoji: "🎉", polite: "컴백 축하해요", casual: "컴백 축하해" },
    thanks:     { emoji: "🥹", polite: "항상 고마워요", casual: "항상 고마워" },
    fansign:    { emoji: "✍️", polite: "오늘 만나서 너무 반가웠어요", casual: "오늘 만나서 너무 반가웠어" },
    after_show: { emoji: "🎤", polite: "오늘 수고했어요", casual: "오늘 수고했어" }
  };

  /* Curated examples. `{call}` is replaced with the chosen title + ", " (or nothing). */
  var PRESETS = [
    {
      id: "missing",
      tag: "Missing you",
      flag: "🇺🇸",
      situation: "anytime",
      text: "I missed you so much 😭 Thank you for always being my light.",
      terms: [],
      meanings: {
        letter: "A soft letter: you missed them and thank them for being your light.",
        cheesy: "Over-the-top: your heart aches because you missed them so much.",
        comment: "Short comment: 'I missed you so much 😭 you're always my light.'"
      },
      out: {
        polite: {
          letter: "{call}오늘도 너무 보고 싶었어요. 항상 제 빛이 되어 줘서 진짜 고마워요. 그 빛 덕분에 힘든 날도 잘 버틸 수 있었어요.",
          cheesy: "{call}보고 싶어서 심장이 미치겠어요… 오늘도 내 하루의 빛이 되어 줘서 감사해요! 역시 내 최애는 최고예요 💘",
          comment: "{call}보고 싶어요 진짜 😭 항상 내 빛이에요, 고마워요!"
        },
        casual: {
          letter: "{call}오늘도 너무 보고 싶었어. 항상 내 빛이 되어 줘서 진짜 고마워. 덕분에 힘든 날도 잘 버틸 수 있었어.",
          cheesy: "{call}보고 싶어서 심장이 미치겠어… 이러다 진짜 병 나겠어. 항상 내 빛이 되어 줘서 고마워, 역시 내 최애는 최고야 💘",
          comment: "{call}보고 싶었어 진짜 😭 항상 내 빛이야, 고마워!"
        }
      }
    },
    {
      id: "birthday",
      tag: "Birthday",
      flag: "🇺🇸",
      situation: "birthday",
      text: "Happy birthday! I'm so thankful that you were born. Stay healthy and happy forever.",
      terms: [],
      meanings: {
        letter: "A sincere birthday letter: thankful they were born, wishing health and happiness.",
        cheesy: "Birthday simp: the whole world is celebrating your bias today.",
        comment: "Short birthday comment with a cake."
      },
      out: {
        polite: {
          letter: "{call}생일 진심으로 축하해요! 세상에 태어나 줘서 정말 고마워요. 앞으로도 아프지 말고 늘 건강하고 행복하기만 하세요.",
          cheesy: "{call}생일 축하해요! 태어나 줘서 이 세상에 내 최애가 생긴 거잖아요… 오늘 하루는 온 세상이 최애를 축하하는 날이에요. 평생 건강하고 행복하세요! 🎂",
          comment: "{call}생일 축하해요! 🎂 태어나 줘서 고마워요, 늘 건강하고 행복해요!"
        },
        casual: {
          letter: "{call}생일 진심으로 축하해! 세상에 태어나 줘서 정말 고마워. 앞으로도 아프지 말고 늘 건강하고 행복하자.",
          cheesy: "{call}생일 축하해! 태어나 줘서 내 세상에 최애가 생긴 거잖아… 오늘 하루는 온 세상이 너를 축하하는 날이야. 평생 건강하고 행복해! 🎂",
          comment: "{call}생일 축하해! 🎂 태어나 줘서 고마워, 늘 건강하고 행복하자!"
        }
      }
    },
    {
      id: "comeback",
      tag: "Comeback",
      flag: "🇺🇸",
      situation: "comeback",
      text: "Congratulations on your comeback! I've been waiting for this album, it's amazing.",
      terms: [
        { from: "comeback", to: "컴백" },
        { from: "album", to: "앨범" }
      ],
      meanings: {
        letter: "Warm congrats for the comeback: you waited for this album and love it.",
        cheesy: "Hyped simp: 'Finally a comeback — this album is a masterpiece!'",
        comment: "Short comeback congrats comment."
      },
      out: {
        polite: {
          letter: "{call}컴백 진심으로 축하해요! 이번 앨범 정말 기다리느라 얼마나 설렜는지 몰라요. 기다린 보람이 있을 만큼 너무 좋아요. 이번 활동도 무리하지 말고 건강하게 해요!",
          cheesy: "{call}드디어 컴백이라니… 기다린 보람이 있어요! 이번 앨범은 그냥 명반이에요. 내 최애가 또 한 번 역사를 썼어요. 이번 활동 완전 대박 나기를! 🔥",
          comment: "{call}컴백 축하해요! 🎉 이번 앨범 진짜 미쳤어요, 기다린 보람 있어요!"
        },
        casual: {
          letter: "{call}컴백 진심으로 축하해! 이번 앨범 정말 기다리느라 얼마나 설렜는지 몰라. 기다린 보람이 있을 만큼 너무 좋아. 이번 활동도 무리하지 말고 건강하게 하자!",
          cheesy: "{call}드디어 컴백이라니… 기다린 보람 있어! 이번 앨범은 그냥 명반이야. 내 최애가 또 한 번 역사를 썼어. 이번 활동 완전 대박 나자! 🔥",
          comment: "{call}컴백 축하해! 🎉 이번 앨범 진짜 미쳤어, 기다린 보람 있어!"
        }
      }
    },
    {
      id: "after_show",
      tag: "After the show",
      flag: "🇺🇸",
      situation: "after_show",
      text: "You did so well on today's stage! Please rest and eat well.",
      terms: [],
      meanings: {
        letter: "Proud of today's stage, telling them to rest and eat well.",
        cheesy: "Dramatic stage praise: 'I couldn't take my eyes off you.'",
        comment: "Short cheer after a stage."
      },
      out: {
        polite: {
          letter: "{call}오늘 무대 정말 너무 수고했어요! 무대 위에서 빛나는 모습이 너무 멋있었어요. 집에 가서 푹 쉬고 맛있는 거 꼭 챙겨 먹어요.",
          cheesy: "{call}오늘 무대 뭐예요… 눈을 뗄 수가 없었어요. 오늘 스테이지로 또 반했어요, 최애가 이렇게 멋져도 되는 건가요? 이제 밥 잘 먹고 푹 쉬어요! 🫠",
          comment: "{call}오늘 무대 최고였어요! 👏 수고했어요, 밥 잘 챙겨 먹고 푹 쉬어요!"
        },
        casual: {
          letter: "{call}오늘 무대 정말 수고했어! 무대 위에서 빛나는 모습이 너무 멋있었어. 집에 가서 푹 쉬고 맛있는 거 꼭 챙겨 먹어.",
          cheesy: "{call}오늘 무대 뭐야… 눈을 뗄 수가 없었어. 오늘 스테이지로 또 반했어, 최애가 이렇게 멋져도 되는 거야? 이제 밥 잘 먹고 푹 쉬어! 🫠",
          comment: "{call}오늘 무대 최고였어! 👏 수고했어, 밥 잘 챙겨 먹고 푹 쉬어!"
        }
      }
    },
    {
      id: "debut",
      tag: "Thank you",
      flag: "🇺🇸",
      situation: "thanks",
      text: "Thank you for debuting. Because of you I smile every day.",
      terms: [
        { from: "debuting", to: "데뷔" }
      ],
      meanings: {
        letter: "Thankful for their debut — they make you smile every day.",
        cheesy: "'Debuting was a gift to me' — happy every day because of them.",
        comment: "Short thank-you comment."
      },
      out: {
        polite: {
          letter: "{call}데뷔해 줘서 정말 고마워요. 덕분에 저는 매일매일 웃으면서 지내요. 앞으로도 오래오래 함께해요.",
          cheesy: "{call}데뷔라는 선물을 줘서 감사해요… 덕분에 요즘 매일이 행복이에요. 제가 이 덕질을 포기 못 하는 이유가 바로 최애예요 🥹",
          comment: "{call}데뷔해 줘서 고마워요 🥹 덕분에 매일 웃어요!"
        },
        casual: {
          letter: "{call}데뷔해 줘서 정말 고마워. 덕분에 난 매일매일 웃으면서 지내. 앞으로도 오래오래 함께하자.",
          cheesy: "{call}데뷔라는 선물을 줘서 고마워… 덕분에 요즘 매일이 행복이야. 내가 이 덕질을 못 끊는 이유가 바로 네가 최애라서야 🥹",
          comment: "{call}데뷔해 줘서 고마워 🥹 덕분에 매일 웃어!"
        }
      }
    },
    {
      id: "jp_birthday",
      tag: "日本語 · 誕生日",
      flag: "🇯🇵",
      situation: "birthday",
      text: "誕生日おめでとうございます！いつもありがとうございます。これからもずっと応援しています。",
      terms: [],
      meanings: {
        letter: "Polite birthday letter: thank you always, I'll keep cheering for you.",
        cheesy: "Birthday simp: 'I'm so lucky my bias exists in this world.'",
        comment: "Short birthday + support comment."
      },
      out: {
        polite: {
          letter: "{call}생일 축하해요! 항상 고마워요. 앞으로도 쭉 응원하고 있을게요.",
          cheesy: "{call}생일 축하해요! 항상 고마워요… 이 세상에 최애가 있어서 얼마나 다행인지 몰라요. 앞으로도 쭉 응원할게요, 최애의 모든 날을 축복해요! 🎂",
          comment: "{call}생일 축하해요! 🎉 항상 고마워요, 쭉 응원할게요!"
        },
        casual: {
          letter: "{call}생일 축하해! 항상 고마워. 앞으로도 쭉 응원할게.",
          cheesy: "{call}생일 축하해! 항상 고마워… 이 세상에 최애가 있어서 얼마나 다행인지 몰라. 앞으로도 쭉 응원할게, 최애의 모든 날을 축복해! 🎂",
          comment: "{call}생일 축하해! 🎉 항상 고마워, 쭉 응원할게!"
        }
      }
    }
  ];

  /* 100+ fandom terms: [English, Japanese, Korean] */
  var GLOSSARY_RAW = [
    ["bias", "推し", "최애"],
    ["my bias", "私の推し", "내 최애"],
    ["ult bias", "最推し", "본진"],
    ["my ult", "最推し", "본진"],
    ["bias wrecker", "推し変", "차애"],
    ["bias list", "推し順", "최애 순위"],
    ["fandom", "ファンダム", "팬덤"],
    ["stan", "ファン", "덕질하다"],
    ["debut", "デビュー", "데뷔"],
    ["comeback", "カムバック", "컴백"],
    ["title track", "タイトル曲", "타이틀곡"],
    ["b-side", "収録曲", "수록곡"],
    ["album", "アルバム", "앨범"],
    ["mini album", "ミニアルバム", "미니앨범"],
    ["full album", "フルアルバム", "정규앨범"],
    ["repackage", "リパッケージ", "리패키지"],
    ["concept", "コンセプト", "컨셉"],
    ["teaser", "ティーザー", "티저"],
    ["music show", "音楽番組", "음악방송"],
    ["stage", "ステージ", "무대"],
    ["fancam", "直カメ", "직캠"],
    ["fansign", "ファンサイン会", "팬싸"],
    ["fan meeting", "ファンミーティング", "팬미팅"],
    ["photocard", "フォトカード", "포토카드"],
    ["poca", "フォカ", "포카"],
    ["selca", "セルカ", "셀카"],
    ["selfie", "自撮り", "셀카"],
    ["lightstick", "ペンライト", "응원봉"],
    ["fan chant", "ファンチャント", "응원법"],
    ["official fanclub", "公式ファンクラブ", "공식 팬클럽"],
    ["membership", "メンバーシップ", "멤버십"],
    ["concert", "コンサート", "콘서트"],
    ["world tour", "ワールドツアー", "월드투어"],
    ["birthday cafe", "誕生日カフェ", "생일카페"],
    ["subway ad", "地下鉄広告", "지하철 광고"],
    ["streaming", "ストリーミング", "스트리밍"],
    ["voting", "投票", "투표"],
    ["all-kill", "オールキル", "올킬"],
    ["chart", "チャート", "차트"],
    ["aegyo", "アギョ", "애교"],
    ["maknae", "マンネ", "막내"],
    ["leader", "リーダー", "리더"],
    ["main vocal", "メインボーカル", "메인보컬"],
    ["main dancer", "メインダンサー", "메인댄서"],
    ["visual", "ビジュアル", "비주얼"],
    ["center", "センター", "센터"],
    ["oppa", "オッパ", "오빠"],
    ["unnie", "オンニ", "언니"],
    ["hyung", "ヒョン", "형"],
    ["nuna", "ヌナ", "누나"],
    ["noona", "ヌナ", "누나"],
    ["sunbae", "先輩", "선배"],
    ["hoobae", "後輩", "후배"],
    ["idol", "アイドル", "아이돌"],
    ["member", "メンバー", "멤버"],
    ["solo", "ソロ", "솔로"],
    ["unit", "ユニット", "유닛"],
    ["disband", "解散", "해체"],
    ["enlistment", "入隊", "입대"],
    ["military service", "軍服務", "군복무"],
    ["discharge", "除隊", "전역"],
    ["sasaeng", "サセン", "사생"],
    ["akgae", "悪質ファン", "악개"],
    ["anti", "アンチ", "안티"],
    ["daesang", "大賞", "대상"],
    ["bonsang", "本賞", "본상"],
    ["rookie", "新人", "신인"],
    ["rookie of the year", "新人賞", "신인상"],
    ["encore", "アンコール", "앙코르"],
    ["setlist", "セットリスト", "셋리스트"],
    ["merch", "グッズ", "굿즈"],
    ["goods", "グッズ", "굿즈"],
    ["pre-order benefit", "予約特典", "특전"],
    ["pob", "特典", "특전"],
    ["trading", "交換", "교환"],
    ["sealed", "未開封", "미개봉"],
    ["lucky draw", "ラキドロ", "럭키드로우"],
    ["pop-up store", "ポップアップストア", "팝업스토어"],
    ["photobook", "フォトブック", "포토북"],
    ["behind", "ビハインド", "비하인드"],
    ["vlog", "ブイログ", "브이로그"],
    ["variety show", "バラエティ", "예능"],
    ["weverse", "Weverse", "위버스"],
    ["bubble", "Bubble", "버블"],
    ["fancafe", "ファンカフェ", "팬카페"],
    ["fan letter", "ファンレター", "팬레터"],
    ["choreography", "振り付け", "안무"],
    ["music video", "ミュージックビデオ", "뮤직비디오"],
    ["point choreography", "ポイントダンス", "포인트 안무"],
    ["line distribution", "パート分け", "파트 분배"],
    ["slogan", "スローガン", "슬로건"],
    ["cup sleeve", "カップホルダー", "컵홀더"],
    ["coffee truck", "コーヒーカー", "커피차"],
    ["full group", "完全体", "완전체"],
    ["chemistry", "ケミ", "케미"],
    ["fanservice", "ファンサービス", "팬서비스"],
    ["finger heart", "指ハート", "손하트"],
    ["ending fairy", "エンディング妖精", "엔딩요정"],
    ["killing part", "キリングパート", "킬링파트"],
    ["dance challenge", "ダンスチャレンジ", "댄스 챌린지"],
    ["relay dance", "リレーダンス", "릴레이댄스"],
    ["high note", "高音", "고음"],
    ["live", "ライブ", "라이브"],
    ["sasaeng fan", "サセンファン", "사생팬"],
    ["bias's birthday", "推しの誕生日", "최애 생일"],
    ["debut anniversary", "デビュー記念日", "데뷔 기념일"],
    ["pre-recording", "事前録画", "사전녹화"],
    ["ending stage", "ラストステージ", "엔딩 무대"],
    ["dance practice", "練習動画", "안무 영상"]
  ];
  var GLOSSARY = GLOSSARY_RAW.map(function (row) {
    return { en: row[0], ja: row[1], ko: row[2] };
  });

  /* Offline demo phrasebook — English.
   * Each rule adds one Korean clause (polite / casual) when its pattern matches. */
  var EN_RULES = [
    { id: "comeback_congrats", re: /\bcongrats?\b[^.!?]*\bcomeback\b|\bcongratulations?\b[^.!?]*\bcomeback\b|\bcomeback\b[^.!?]*\bcongrats?\b/i,
      ko: { polite: "컴백 진심으로 축하해요", casual: "컴백 진심으로 축하해" } },
    { id: "birthday", re: /\bbirthday\b|\bb-?day\b/i,
      ko: { polite: "생일 축하해요", casual: "생일 축하해" } },
    { id: "debut", re: /\bdebut(ed|ing)?\b/i,
      ko: { polite: "데뷔해 줘서 고마워요", casual: "데뷔해 줘서 고마워" } },
    { id: "fansign", re: /\bfan\s*sign(ing)?\b|\bfansign\b/i,
      ko: { polite: "오늘 만나서 너무 반가웠어요", casual: "오늘 만나서 너무 반가웠어" } },
    { id: "miss", re: /\bmiss(ed|ing)?\s+(you|u|ya)\b|\bi\s+miss\b/i,
      ko: { polite: "보고 싶었어요", casual: "보고 싶었어" } },
    { id: "love", re: /\b(i\s+)?love\s+(you|u)\b|\badore\s+(you|u)\b/i,
      ko: { polite: "사랑해요", casual: "사랑해" } },
    { id: "thank", re: /\bthank(s|ing)?\b|\bthank\s+u\b|\bgrateful\b|\bappreciate\b|\bthx\b/i,
      ko: { polite: "고마워요", casual: "고마워" } },
    { id: "proud", re: /\bproud\b/i,
      ko: { polite: "정말 자랑스러워요", casual: "정말 자랑스러워" } },
    { id: "did_well", re: /\b(did|do(ing)?)\s+(so\s+|really\s+)?well\b|\bgood\s+job\b|\bkilled\s+it\b|\bslay(ed)?\b/i,
      ko: { polite: "정말 수고했어요", casual: "정말 수고했어" } },
    { id: "rest", re: /\brest\b|\bsleep\b/i,
      ko: { polite: "푹 쉬어요", casual: "푹 쉬어" } },
    { id: "eat", re: /\beat\b|\bmeal\b|\bfood\b/i,
      ko: { polite: "밥 잘 챙겨 먹어요", casual: "밥 잘 챙겨 먹어" } },
    { id: "healthy", re: /\b(stay|be|keep)\s+(healthy|safe)\b|\bhealth\b/i,
      ko: { polite: "아프지 말고 건강하세요", casual: "아프지 말고 건강하자" } },
    { id: "happy", re: /\bhappy\b/i, skipIf: ["birthday"],
      ko: { polite: "늘 행복하세요", casual: "늘 행복하자" } },
    { id: "support", re: /\b(support|cheer(ing)?)\b/i,
      ko: { polite: "항상 응원할게요", casual: "항상 응원할게" } },
    { id: "light", re: /\bmy\s+light\b/i,
      ko: { polite: "내 빛이 되어 줘서 고마워요", casual: "내 빛이 되어 줘서 고마워" } },
    { id: "everything", re: /\bmy\s+(everything|world)\b/i,
      ko: { polite: "내 전부예요", casual: "내 전부야" } },
    { id: "smile", re: /\bsmile\b/i,
      ko: { polite: "매일 웃게 해요", casual: "매일 웃게 해" } },
    { id: "album", re: /\balbum\b/i,
      ko: { polite: "이번 앨범 너무 좋아요", casual: "이번 앨범 너무 좋아" } },
    { id: "amazing", re: /\b(amazing|incredible|awesome|masterpiece|so\s+good|lit)\b/i, skipIf: ["album"],
      ko: { polite: "진짜 너무 좋아요", casual: "진짜 너무 좋아" } },
    { id: "cute", re: /\b(cute|adorable)\b/i,
      ko: { polite: "너무 귀여워요", casual: "너무 귀여워" } },
    { id: "cool", re: /\b(cool|handsome|pretty|beautiful|gorgeous)\b/i,
      ko: { polite: "너무 멋있어요", casual: "너무 멋있어" } },
    { id: "voice", re: /\b(voice|singing|vocal)\b/i,
      ko: { polite: "목소리가 너무 좋아요", casual: "목소리가 너무 좋아" } },
    { id: "stage", re: /\b(stage|performance)\b/i,
      ko: { polite: "무대 너무 멋있었어요", casual: "무대 너무 멋있었어" } },
    { id: "wait", re: /\bwait(ed|ing)?\b/i,
      ko: { polite: "기다리느라 설렜어요", casual: "기다리느라 설렜어" } },
    { id: "dont_cry", re: /\bdon'?t\s+cry\b/i,
      ko: { polite: "울지 마요", casual: "울지 마" } },
    { id: "take_care", re: /\btake\s+care\b/i,
      ko: { polite: "몸 조심해요", casual: "몸 조심해" } },
    { id: "concert", re: /\bconcert\b/i,
      ko: { polite: "콘서트 너무 좋았어요", casual: "콘서트 너무 좋았어" } }
  ];

  /* Offline demo phrasebook — Japanese (substring match). */
  var JA_RULES = [
    { id: "ja_birthday", re: /誕生日おめでとう|お誕生日おめでとう/, ko: { polite: "생일 축하해요", casual: "생일 축하해" } },
    { id: "ja_debut", re: /デビュー/, ko: { polite: "데뷔해 줘서 고마워요", casual: "데뷔해 줘서 고마워" } },
    { id: "ja_comeback", re: /カムバック|カムバ/, ko: { polite: "컴백 축하해요", casual: "컴백 축하해" } },
    { id: "ja_tired", re: /お疲れ様|おつかれ/, ko: { polite: "수고했어요", casual: "수고했어" } },
    { id: "ja_miss", re: /会いたい|寂しい/, ko: { polite: "보고 싶었어요", casual: "보고 싶었어" } },
    { id: "ja_love", re: /大好き|愛してる/, ko: { polite: "너무 좋아해요", casual: "너무 좋아해" } },
    { id: "ja_like", re: /好き/, ko: { polite: "좋아해요", casual: "좋아해" } },
    { id: "ja_cute", re: /かわいい|可愛い/, ko: { polite: "너무 귀여워요", casual: "너무 귀여워" } },
    { id: "ja_cool", re: /かっこいい|カッコいい/, ko: { polite: "너무 멋있어요", casual: "너무 멋있어" } },
    { id: "ja_hwaiting", re: /頑張って|ファイト/, ko: { polite: "힘내요", casual: "힘내" } },
    { id: "ja_healthy", re: /元気/, ko: { polite: "아프지 말고 건강하세요", casual: "아프지 말고 건강하자" } },
    { id: "ja_happy", re: /幸せ|しあわせ/, ko: { polite: "늘 행복하세요", casual: "늘 행복하자" } },
    { id: "ja_smile", re: /笑顔|笑って/, ko: { polite: "매일 웃게 해요", casual: "매일 웃게 해" } },
    { id: "ja_rest", re: /休んで|寝て/, ko: { polite: "푹 쉬어요", casual: "푹 쉬어" } },
    { id: "ja_eat", re: /食べて/, ko: { polite: "밥 잘 챙겨 먹어요", casual: "밥 잘 챙겨 먹어" } },
    { id: "ja_album", re: /アルバム/, ko: { polite: "앨범 너무 좋아요", casual: "앨범 너무 좋아" } },
    { id: "ja_stage", re: /ステージ|舞台/, ko: { polite: "무대 너무 멋있었어요", casual: "무대 너무 멋있었어" } },
    { id: "ja_support", re: /応援/, ko: { polite: "항상 응원할게요", casual: "항상 응원할게" } },
    { id: "ja_thanks", re: /ありがとう|感謝/, ko: { polite: "고마워요", casual: "고마워" } },
    { id: "ja_congrats", re: /おめでとう/, ko: { polite: "축하해요", casual: "축하해" } }
  ];

  window.FANTONE_DATA = {
    TONES: TONES,
    ADDRESSES: ADDRESSES,
    SITUATIONS: SITUATIONS,
    SITUATION_BASE: SITUATION_BASE,
    PRESETS: PRESETS,
    GLOSSARY: GLOSSARY,
    EN_RULES: EN_RULES,
    JA_RULES: JA_RULES
  };
})();
