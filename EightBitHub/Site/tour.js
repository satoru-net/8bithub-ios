/* RE-8 の 入門ツアー (BASIC-HUB の tour.js と 同じ 形)。キャラクターが 作る 画面の 上で 1 歩ずつ 案内する。
   書く → ▶ 実行 → 画面で 見る。コースは 3 つ (BASIC-HUB と 同じ): basic 初級 (字・絵)、mid 中級 (うごかす・ひろう)、adv 上級 (ゲームに しあげる)。
   index.html の tab()・edSub()・#src・#go2 を 使う。せりふは 英語の ときは en を 出す */
(() => {
  'use strict';
  const EN = window.LANG === 'en';
  const F = [["................","GGG....G.....GGG",".GGG..GG....GGG.","..GGGGGGGGGGGG..","...GGGGGGGGGG...","...GGGGGGGGGG...","...GGWWWWWWGG...","...GW#WWWW#WG...","...GW#WWWW#WG...","...GPWW##WWPG...","...GGWWWWWWGG...","...G..WWWW..G...","...WWWGGGGWWW...","...W.WWGGWW.W...",".....WWWWWW.....",".....GGGGGG.....","......#..#......",".....##..##....."],["................","GG....G.....GGG.","GGG..GG....GGG..",".GGGGGGGGGGGG...","..GGGGGGGGGG....","..GGGGGGGGGG....","..GGWWWWWWGG....","..GW#WWWW#WG....","..GW#WWWW#WG....","..GPWW##WWPG....",".WGGWWWWWWGG....",".WG..WWWW..G....",".W.WWGGGGWW.....","..W.WWGGWW.W....","....WWWWWW..W...","....GGGGGG......","....#...#.......","...##....##....."],["GGG....G.....GGG",".GGG..GG....GGG.","..GGGGGGGGGGGG..","...GGGGGGGGGG...","...GGGGGGGGGG...","...GGWWWWWWGG...","...GW#WWWW#WG...","...GW#WWWW#WG...",".W.GPWW##WWPG.W.","..WGGWWWWWWGGW..","..WG..WWWW..GW..","....WWGGGGWW....",".....WWGGWW.....",".....WWWWWW.....",".....GGGGGG.....",".....#....#.....","....##....##....","................"],["................",".GGG....G.....GG","..GGG..GG....GGG","...GGGGGGGGGGGG.","....GGGGGGGGGG..","....GGGGGGGGGG..","....GGWWWWWWGG..","....GW#WWWW#WG..","....GW#WWWW#WG..","....GPWW##WWPG..","....GGWWWWWWGGW.","....G..WWWW..GW.",".....WWGGGGWW.W.","....W.WWGGWW.W..","...W..WWWWWW....","......GGGGGG....",".......#...#....",".....##....##..."],["................","................","................","GGG....G.....GGG",".GGG..GG....GGG.","..GGGGGGGGGGGG..","...GGGGGGGGGG...","...GGGGGGGGGG...","...GGWWWWWWGG...","...GW#WWWW#WG...","...GW#WWWW#WG...","...GPWW##WWPG...","...GGWWWWWWGG...","...G..WWWW..G...","W..WWWGGGGWWW..W",".WW.WWGGGGWW.WW.",".....GGGGGG.....","....##....##...."],["................","GGG....G.....GGG",".GGG..GG....GGG.","..GGGGGGGGGGGG..","...GGGGGGGGGG...","...GGGGGGGGGG...","...GGWWWWWWGG...","...GW#WWWW#WG...","...GW#WWWW#WG.W.","...GPWW##WWPG.W.","...GGWWWWWWGG.W.","...G..WWWW..GW..","...WWWGGGGWW....","...W.WWGGWW.....",".....WWWWWW.....",".....GGGGGG.....","......#..#......",".....##..##....."]];
  const COL = { '#': '#000', P: '#ff8ab4', W: '#fff', G: '#3cc85a' };
  const PIC = `sprite.set(1, ["00111100","01111110","11211211","11111111",
               "11111111","11011011","01100110","00111100"]);`;
  const STAR = `
sprite.set(2, ["00033000","00033000","33333333","03333330",
               "00333300","03300330","33000033","00000000"]);`;
  const SONG = `bgm("T140L8O5CEGEC4G4 FAGF E4C4", "T140L4O3CGFC");`;
  const MOVE = `
  if (stick(0) === 3) x += 3;
  if (stick(0) === 7) x -= 3;`;
  const TOUCH = `
  if (touch.down()) x = touch.x();`;
  const EDGE = `
  if (x < 8) x = 8;
  if (x > 240) x = 240;`;
  // 初級: 字・タイル・くりかえし・色
  const B1 = `print(10, 12, "HELLO RE-8");`;
  const B2 = B1 + `
tile.set(1, ["22222222","21212121","11111111","11111111",
             "11011111","11111111","11111011","11111111"]);
for (let i = 0; i < 32; i++) {
  tile.put(i, 26, 1);
}`;
  const B3 = `palette.bg([0x0F, 0x00, 0x27, 0x30]);
` + B2;
  // 中級: スプライト・十字キー・タッチ・ほし・あたり判定と 点数
  const M1 = PIC + `
let x = 120;
while (true) {
  sprite.put(0, 1, x, 200, 0);
  vsync();
}`;
  const M2 = PIC + `
let x = 120;
while (true) {` + MOVE + EDGE + `
  sprite.put(0, 1, x, 200, 0);
  vsync();
}`;
  const M3 = PIC + `
let x = 120;
while (true) {` + MOVE + TOUCH + EDGE + `
  sprite.put(0, 1, x, 200, 0);
  vsync();
}`;
  const M4 = PIC + STAR + `
let x = 120, sx = 100, sy = 0;
while (true) {` + MOVE + TOUCH + EDGE + `
  sy += 2;
  if (sy > 230) {
    sy = 0;
    sx = 8 + rnd(232);
  }
  sprite.put(0, 1, x, 200, 0);
  sprite.put(1, 2, sx, sy, 1);
  vsync();
}`;
  const M5 = PIC + STAR + `
let x = 120, sx = 100, sy = 0, score = 0;
print(1, 1, "SCORE");
while (true) {` + MOVE + TOUCH + EDGE + `
  sy += 2;
  if (sy > 230) {
    sy = 0;
    sx = 8 + rnd(232);
  }
  if (Math.abs(sx - x) < 10 && Math.abs(sy - 200) < 10) {
    score++;
    beep(80);
    print(7, 1, score);
    sy = 0; sx = 8 + rnd(232);
  }
  sprite.put(0, 1, x, 200, 0);
  sprite.put(1, 2, sx, sy, 1);
  vsync();
}`;
  // 上級: 配列・関数・音楽・タイトルと ゲーム オーバー・ハイスコア。中級の さいごの 形 (M5) から はじめる
  const A1 = PIC + STAR + `
const sx = [40, 120, 200];
const sy = [0, 80, 160];
let x = 120, score = 0;
print(1, 1, "SCORE");
while (true) {` + MOVE + TOUCH + EDGE + `
  for (let i = 0; i < 3; i++) {
    sy[i] += 2;
    if (sy[i] > 230) {
      sy[i] = 0;
      sx[i] = 8 + rnd(232);
    }
    if (Math.abs(sx[i] - x) < 10 && Math.abs(sy[i] - 200) < 10) {
      sy[i] = 0; sx[i] = 8 + rnd(232);
      score++; beep(80); print(7, 1, score);
    }
    sprite.put(1 + i, 2, sx[i], sy[i], 1);
  }
  sprite.put(0, 1, x, 200, 0);
  vsync();
}`;
  const DROP = `
function drop(i) {
  sy[i] = 0;
  sx[i] = 8 + rnd(232);
}`;
  const A2 = PIC + STAR + `
const sx = [40, 120, 200];
const sy = [0, 80, 160];
let x = 120, score = 0;` + DROP + `
print(1, 1, "SCORE");
while (true) {` + MOVE + TOUCH + EDGE + `
  for (let i = 0; i < 3; i++) {
    sy[i] += 2;
    if (sy[i] > 230) drop(i);
    if (Math.abs(sx[i] - x) < 10 && Math.abs(sy[i] - 200) < 10) {
      drop(i); score++; beep(80); print(7, 1, score);
    }
    sprite.put(1 + i, 2, sx[i], sy[i], 1);
  }
  sprite.put(0, 1, x, 200, 0);
  vsync();
}`;
  const A3 = PIC + STAR + `
const sx = [40, 120, 200];
const sy = [0, 80, 160];
let x = 120, score = 0, miss = 0;` + DROP + `
print(1, 1, "SCORE");
` + SONG + `
while (true) {` + MOVE + TOUCH + EDGE + `
  for (let i = 0; i < 3; i++) {
    sy[i] += 2;
    if (sy[i] > 230) {
      drop(i);
      miss++;
      beep(800);
    }
    if (Math.abs(sx[i] - x) < 10 && Math.abs(sy[i] - 200) < 10) {
      drop(i); score++; beep(80); print(7, 1, score);
    }
    sprite.put(1 + i, 2, sx[i], sy[i], 1);
  }
  sprite.put(0, 1, x, 200, 0);
  vsync();
}`;
  // 上級の 仕上げ: タイトルと ゲーム オーバーを 関数に まとめる (hs = ハイスコアを 入れるか)
  const PLAY = hs => PIC + STAR + `
const sx = [40, 120, 200];
const sy = [0, 80, 160];
let x = 120, score = 0, miss = 0;` + (hs ? `
let hi = keep.load("HI");` : '') + DROP + `
function title() {
  print(11, 14, "PRESS A  ");
  while (!strig(0)) vsync();
  print(11, 14, "         ");
}
function over() {
  bgm.stop();` + (hs ? `
  if (score > hi) {
    hi = score;
    keep.save("HI", hi);
    print(23, 1, hi);
  }` : '') + `
  print(11, 14, "GAME OVER");
  for (let t = 0; t < 120; t++) vsync();
}
print(1, 1, "SCORE");` + (hs ? `
print(20, 1, "HI");
print(23, 1, hi);` : '') + `
while (true) {
  title();
  score = 0; miss = 0;
  print(7, 1, "     ");
  ` + SONG + `
  while (miss < 5) {` + MOVE.replace(/\n/g, '\n  ') + TOUCH.replace(/\n/g, '\n  ') + EDGE.replace(/\n/g, '\n  ') + `
    for (let i = 0; i < 3; i++) {
      sy[i] += 2;
      if (sy[i] > 230) {
        drop(i);
        miss++;
        beep(800);
      }
      if (Math.abs(sx[i] - x) < 10 && Math.abs(sy[i] - 200) < 10) {
        drop(i); score++; beep(80); print(7, 1, score);
      }
      sprite.put(1 + i, 2, sx[i], sy[i], 1);
    }
    sprite.put(0, 1, x, 200, 0);
    vsync();
  }
  over();
}`;
  const A4 = PLAY(0), A5 = PLAY(1);

  // t: せりふ / en: 英語 / at: 光らせる 場所 / code: キャラが 書く プログラム / pre: はじめに すぐ 入れる プログラム / k: 色を つけて 線で むすぶ 言葉
  // wait: 'run' は 実行されるまで 待つ / mine: 自分で かえる 番 / pose: 動き
  const RUN = (t, en) => ({ t: t || '右上の「▶ 実行」を おしてみて！', en: en || 'Press the “▶ Run” button at the top right!', at: '#go2', wait: 'run' });
  const ED = (t, en, code, k) => ({ t, en, at: '#edwrap', code, k });
  const SCR = (t, en, pose) => ({ t, en, at: '#cv', pose: pose || 'jump' });
  const MINE = (t, en, k) => ({ t, en, at: '#edwrap', wait: 'run', mine: 1, k });
  const BASIC = [
    { t: 'やあ！ RE-8 入門ツアーの 初級へ ようこそ。\nJavaScript で 8 ビットの ゲーム機に 字と 絵を 出すよ。3 分で おわるよ。', en: 'Hi! Welcome to the RE-8 Beginner tour.\nYou will put text and pictures on an 8-bit game console with JavaScript. It takes 3 minutes.', pose: 'wave' },
    ED('ここが プログラムを 書く ところ。\nまず HELLO RE-8 と 出す 1 行を、ぼくが 書いてみるね。', 'This is where you write the program.\nLet me write a line that shows HELLO RE-8.', B1, ['HELLO RE-8']),
    ED('print(よこ, たて, 字) は 画面に 字を 出す 命令。\n画面は よこ 32 ます、たて 30 ます だよ。', 'print(x, y, text) shows text on the screen.\nThe screen is 32 squares across and 30 down.', undefined, ['print']),
    RUN(),
    SCR('HELLO RE-8 と 出たね！\nきみの プログラムが、ゲーム機の 機械語に なって うごいたんだ。', 'There it is: HELLO RE-8!\nYour program became machine code and ran inside the console.'),
    ED('つぎは 背景の 絵。tile.set で 8×8 の 絵を 作って、tile.put で ならべるよ。\n数字の 0〜3 が 色だよ。', 'Next, a background picture. tile.set makes an 8×8 picture and tile.put places it.\nThe digits 0–3 are colors.', B2, ['tile.set', 'tile.put']),
    ED('for は くりかえし。i を 0 から 31 まで かえながら、よこ 1 列に じめんを ならべるよ。', 'for repeats. i goes from 0 to 31, placing ground all along the row.', undefined, ['for']),
    RUN('「▶ 実行」で 見てみよう！', 'Press “▶ Run” to see it!'),
    SCR('下に じめんが できたね。', 'Now there is ground at the bottom.'),
    ED('色も かえられるよ。palette.bg に 色の 番号を 4 つ ならべる。\n0x0F は 黒、0x27 は オレンジ、0x30 は 白。', 'You can change colors too. palette.bg takes 4 color numbers.\n0x0F is black, 0x27 is orange, 0x30 is white.', B3, ['palette.bg', '0x0F', '0x27']),
    RUN('「▶ 実行」で 見てみよう！', 'Press “▶ Run” to see it!'),
    SCR('夜の 景色に なったね。\n番号を かえると、ちがう 色に なるよ。', 'Now it looks like night.\nChange the numbers to get other colors.'),
    MINE('こんどは きみの 番！\nHELLO RE-8 を すきな ことば (英字か かな) に かえて、「▶ 実行」を おしてみて。', 'Your turn!\nChange HELLO RE-8 to any words (letters or kana) and press “▶ Run”.', ['HELLO RE-8']),
    SCR('できたね！ じぶんで かえて ためす。\nこれが いちばんの 近道だよ。', 'You did it! Change things and try.\nThat is the fastest way to learn.'),
    { t: 'サンプルの ゲームの プログラムも 開けるよ。\n中を 見て まねしよう。', en: 'You can open the programs of the sample games here.\nLook inside and copy ideas.', at: '#samplebtn' },
    { t: '命令を わすれたら「命令一覧」を 見てね。', en: 'If you forget a command, check “Commands”.', at: '#refbtn' },
    { t: 'これで 初級は おしまい。\nつぎは 中級で、キャラを うごかして ほしを ひろおう！', en: 'That is the end of the Beginner tour.\nNext, in Intermediate, move a character and catch stars!', pose: 'dance', end: 1 },
  ];
  const MID = [
    { t: '中級へ ようこそ。\nキャラを 十字キーや タッチで うごかして、おちて くる ほしを ひろうよ。5 分くらい。', en: 'Welcome to the Intermediate tour.\nMove a character with the D-pad or touch and catch falling stars. About 5 minutes.', pose: 'wave' },
    ED('うごく キャラは スプライト。sprite.set で 絵を 作り、sprite.put で 出すよ。\nsprite.put(わく, 絵, よこ, たて, 色)。', 'A moving character is a sprite. sprite.set makes the picture and sprite.put shows it.\nsprite.put(slot, picture, x, y, color).', M1, ['sprite.set', 'sprite.put']),
    ED('while (true) は ずっと くりかえし。\nvsync() で 1 コマ 待つ (1 秒 60 コマ)。ゲームは この 形で 書くよ。', 'while (true) repeats forever.\nvsync() waits one frame (60 per second). Games are written in this shape.', undefined, ['while (true)', 'vsync()']),
    RUN(),
    SCR('キャラが 出たね。まだ うごかないよ。', 'The character appears. It does not move yet.'),
    ED('stick(0) は 十字キーの 向き。3 が 右、7 が 左。\n右なら x += 3、左なら x -= 3。x < 8 や x > 240 なら もどして、画面から 出さないよ。', 'stick(0) is the D-pad direction: 3 is right, 7 is left.\nRight does x += 3, left does x -= 3. If x < 8 or x > 240 it is pushed back onto the screen.', M2, ['stick(0)', 'x += 3', 'x < 8']),
    RUN(),
    SCR('十字キー (パソコンは やじるしキー) で、左右に うごかしてみて！', 'Move left and right with the D-pad (arrow keys on a computer)!', 'wave'),
    ED('スマホ でも あそべるように、タッチも 見よう。\ntouch.down() は 画面を さわって いるか、touch.x() は さわった よこの 場所。', 'Let’s add touch so it works on phones too.\ntouch.down() tells if the screen is touched, and touch.x() is where across.', M3, ['touch.down()', 'touch.x()']),
    RUN(),
    SCR('画面を さわったり、マウスで おしたり してみて。\nキャラが その 場所へ とぶよ。', 'Touch the screen or click it with the mouse.\nThe character jumps there.', 'wave'),
    ED('ほしを おとす。sy += 2 で、ほしを 毎コマ 2 ずつ 下へ。\n下まで 来たら 上に もどして、rnd(232) で よこの 場所を でたらめに するよ。', 'Drop a star. sy += 2 moves it down 2 dots every frame.\nAt the bottom it goes back to the top, and rnd(232) picks a random spot across.', M4, ['sy += 2', 'rnd(232)']),
    RUN(),
    SCR('ほしが ふって くるね。', 'Stars are falling.'),
    ED('ひろう しかけ。Math.abs は 差の 大きさ。\nほしと キャラが 10 より ちかければ「ひろった」。score++ で 点を ふやして、beep で ピッ。', 'Catching. Math.abs gives the size of a difference.\nIf the star is closer than 10, you caught it: score++ adds a point and beep makes a sound.', M5, ['Math.abs', 'score++', 'beep']),
    RUN(),
    SCR('ほしを ひろってみて！ SCORE が ふえるよ。', 'Catch the stars! SCORE goes up.', 'wave'),
    MINE('こんどは きみの 番！\nsy += 2 の 2 を 3 に して、ほしを 速く してみて。「▶ 実行」で ためそう。', 'Your turn!\nChange the 2 in sy += 2 to 3 to make the stars faster, then press “▶ Run”.', ['sy += 2']),
    SCR('むずかしく なったね！ 数を かえると、ゲームの 手ごたえが かわるよ。', 'Harder now! Changing numbers changes how the game feels.'),
    { t: 'これで 中級は おしまい。\nつぎは 上級で、音楽と ゲーム オーバーの ある ゲームに しあげよう！', en: 'That is the end of the Intermediate tour.\nNext, in Advanced, finish it as a game with music and a game over!', pose: 'dance', end: 1 },
  ];
  const ADV = [
    { t: '上級へ ようこそ。\n中級で 作った ほし ひろいを、ちゃんと した ゲームに しあげるよ。\nプログラムは 中級の さいごの 形から はじめるね。', en: 'Welcome to the Advanced tour.\nWe will turn the star-catching program from Intermediate into a finished game.\nWe start from the last version of Intermediate.', pose: 'wave', pre: M5, at: '#edwrap' },
    ED('ほしを 3 つに ふやす。const sx = [ ] は 配列、数を ならべて 入れる 箱だよ。\nfor で i を 0〜2 に かえて、sx[i] で 1 つずつ うごかすよ。', 'Three stars. const sx = [ ] is an array, a box holding a row of numbers.\nfor changes i from 0 to 2, and sx[i] moves each star in turn.', A1, ['const sx', 'for', 'sx[i]']),
    RUN(),
    SCR('ほしが 3 つ ふって くるね。', 'Now three stars are falling.'),
    ED('おなじ 書き方が 2 回 あるので、function で まとめよう。\nfunction drop(i) は ほしを 上へ もどす 手つづき。drop(i); で よびだすよ。', 'The same lines appear twice, so let’s bundle them with function.\nfunction drop(i) sends a star back to the top. Call it with drop(i);.', A2, ['function', 'drop(i);']),
    RUN(),
    SCR('うごきは おなじ。でも プログラムは すっきり したね。', 'It plays the same, but the program is tidier.'),
    ED('音楽と ミス。bgm は MML で 曲を 鳴らす。1 つめが メロディ、2 つめが ベース。\nほしを おとしたら miss++ で ミスを かぞえて、beep(800) で ひくい 音。', 'Music and misses. bgm plays MML: the first part is the melody, the second the bass.\nWhen a star falls, miss++ counts it and beep(800) plays a low sound.', A3, ['bgm', 'miss++', 'beep(800)']),
    RUN(),
    SCR('曲が 鳴ったね。(出ない ときは 音量を 見てね)', 'Hear the music? (If not, check your volume.)'),
    ED('タイトルと ゲーム オーバーも 関数に。title() は PRESS A を 出して A ボタンを 待つ。\nwhile (miss < 5) の 中が あそぶ ところ。5 回 ミスすると over() が GAME OVER を 出すよ。', 'Title and game over become functions too. title() shows PRESS A and waits for the A button.\nInside while (miss < 5) is the play. After 5 misses, over() shows GAME OVER.', A4, ['PRESS A', 'while (miss < 5)', 'GAME OVER']),
    RUN(),
    SCR('A ボタン (パソコンは Z キー) で スタート！\n5 回 おとすと GAME OVER、また A で はじまるよ。', 'Press A (Z key on a computer) to start!\nMiss 5 and it is GAME OVER; press A to play again.', 'wave'),
    ED('さいごに ハイスコア。keep.load("HI") で 前の 記録を 読んで、\nこえたら over() の 中の keep.save で のこす。ページを とじても きえないよ。', 'Last, a high score. keep.load("HI") reads the old record,\nand keep.save inside over() stores a new one. It stays even after you close the page.', A5, ['keep.load', 'keep.save']),
    RUN(),
    SCR('あそんで ハイスコアを 出してみて！ HI に のこるよ。', 'Play and set a high score! It stays next to HI.', 'wave'),
    MINE('こんどは きみの 番！\nT140 は 曲の 速さ。2 か所の T140 を T200 に かえて、「▶ 実行」を おしてみて。', 'Your turn!\nT140 is the tempo. Change both T140 to T200 and press “▶ Run”.', ['T140']),
    SCR('曲が 速く なったね！ 曲の ドレミも かえてみよう。', 'The music got faster! Try changing the notes too.'),
    { t: 'できた ゲームは ≡ の メニューから カセットの 絵で 保存できるよ。\nこれで 上級も おしまい。じぶんの ゲームを 作ってみよう！', en: 'You can save your game as a cartridge picture from the ≡ menu.\nThat is the end of the Advanced tour. Go make your own game!', at: '#menub', pose: 'dance', end: 1 },
  ];
  const COURSE = { basic: BASIC, mid: MID, adv: ADV }, NEXTC = { basic: ['mid', '中級へ', 'To Intermediate'], mid: ['adv', '上級へ', 'To Advanced'] };
  const POSE = { talk: [0, 0, 5, 0], wave: [0, 5, 0, 5], type: [0, 1, 0, 3], jump: [0, 2, 0, 2, 4], dance: [0, 1, 2, 3, 4, 5, 2, 5] };
  const $ = id => document.getElementById(id), ta = $('src');
  let STEPS = BASIC, on = false, name = 'basic', i = 0, orig = '', seen = 0, pose = 'talk', tick = 0, timers = [], typing = 0;
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
  const W = (ja, en) => EN ? en : ja;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'tour-lines');
  const hole = el('div', 'tour-hole'), box = el('div', 'tour-box',
    '<canvas width="16" height="18"></canvas><div class="tour-say"><p></p><div class="tour-nav"><span class="tour-n"></span><button type="button" data-a="back"></button><button type="button" data-a="keep" class="keep"></button><button type="button" data-a="more" class="tomid"></button><button type="button" data-a="next" class="go"></button></div></div><button type="button" class="tour-x" data-a="quit">×</button>');
  box.querySelector('[data-a=back]').textContent = W('もどる', 'Back'); box.querySelector('[data-a=keep]').textContent = W('プログラムを のこす', 'Keep the program');
  box.querySelector('.tour-x').setAttribute('aria-label', W('ツアーを やめる', 'Quit the tour'));
  const cv = box.querySelector('canvas'), g = cv.getContext('2d'), say = box.querySelector('p'), nextB = box.querySelector('[data-a=next]'), backB = box.querySelector('[data-a=back]');
  const draw = () => { const f = F[POSE[pose][tick % POSE[pose].length]]; g.clearRect(0, 0, 16, 18);
    for (let y = 0; y < 18; y++) for (let x = 0; x < 16; x++) { const c = COL[f[y][x]]; if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); } } };
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
  const clear = () => { timers.forEach(clearTimeout); timers = []; typing++; writing = false; };
  const narrow = () => matchMedia('(max-width: 979px)').matches;
  const setCode = text => { ta.value = text; ta.dispatchEvent(new Event('input')); };
  const runs = () => window.re8runs || 0;
  function place() {
    if (!on) return;
    const s = STEPS[i], t = s.at && document.querySelector(s.at), r = t && t.offsetParent ? t.getBoundingClientRect() : null;
    if (r) { const p = 6; hole.style.cssText = `left:${r.left - p}px;top:${r.top - p}px;width:${r.width + p * 2}px;height:${Math.min(r.height, innerHeight) + p * 2}px`; }
    else hole.style.cssText = 'left:50%;top:50%;width:0;height:0;border-width:0';
    box.classList.toggle('top', !!r && r.top + Math.min(r.height, 160) / 2 > innerHeight * .55);
    redraw();
  }
  // せりふは 1 文字ずつ (ふきだしを おすと 全部)。文字に あわせて ピピピ
  let full = '', shown = 0, sayT = 0, ac = null;
  const blip = (hz = 1245, at = 0, len = .055, loud = .04) => { try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') { ac.resume().catch(() => {}); return; }
    const t = ac.currentTime + at, car = ac.createOscillator(), mod = ac.createOscillator(), depth = ac.createGain(), vol = ac.createGain();
    car.frequency.value = hz; mod.frequency.value = hz * 2; depth.gain.setValueAtTime(hz * .9, t); depth.gain.exponentialRampToValueAtTime(40, t + len * .8);
    vol.gain.setValueAtTime(loud, t); vol.gain.exponentialRampToValueAtTime(.0006, t + len);
    mod.connect(depth); depth.connect(car.frequency); car.connect(vol); vol.connect(ac.destination); car.start(t); mod.start(t); car.stop(t + len + .01); mod.stop(t + len + .01);
  } catch (_) {} };
  // 言葉と コードを 線で つなぐ (BASIC-HUB と 同じ)。せりふが 出おわったら、説明している 命令に 色を つけて、プログラムの 中の 同じ 命令と 線で 結ぶ。
  // キャラが まだ 書いて いる ところは、書きおわって 見えた ときに 線を のばす。コードが 枠の 外 (スクロール) なら 線は 出さない
  const HUE = ['#ffd23f', '#6ee7ff', '#ff9bd2', '#a6f28f'];
  let links = [], writing = false, rq = 0;
  const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const idc = c => /[\w$]/.test(c || ' ');
  // プログラムの 中で、その 言葉が ある 場所 (文字の 番号)。英字で はじまる/おわる 言葉は、ほかの 名前の 一部に なって いる ものを のぞく (数字で おわる 言葉は 後ろを 見ない。MML の T140L8 など)
  function findIn(code, w, from) {
    for (const start of [from, 0]) for (let p = code.indexOf(w, start); p >= 0; p = code.indexOf(w, p + 1)) {
      if ((!idc(w[0]) || !idc(code[p - 1])) && (!/[A-Za-z_$]/.test(w[w.length - 1]) || !idc(code[p + w.length]))) return p;
    }
    return -1;
  }
  function keys(s, text) {
    if (s.at !== '#edwrap' || !s.k) return [];
    const code = s.code || ta.value; let prev = ''; for (let k = 0; k < i; k++) if (STEPS[k].code || STEPS[k].pre) prev = STEPS[k].code || STEPS[k].pre;
    let from = 0; if (s.code) { while (from < prev.length && prev[from] === code[from]) from++; from = code.lastIndexOf('\n', from) + 1; }
    const out = []; for (const w of s.k) { const at = text.indexOf(w), p = findIn(code, w, from); if (at >= 0 && p >= 0 && out.length < 4) out.push({ w, at, p, born: 0 }); }
    return out.sort((a, b) => a.at - b.at);
  }
  // 説明している 言葉が プログラムの 枠の 中に 見える ように、たてに スクロールする
  function reveal() {
    const ks = links.filter(k => ta.value.substr(k.p, k.w.length) === k.w); if (!ks.length) return;
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 19.5, ys = ks.map(k => ta.value.slice(0, k.p).split('\n').length * lh - lh + 10);
    // ふきだしが 枠に かさなって いる ところは 見えない ものと する (スマホ)
    const t = ta.getBoundingClientRect(), b = box.getBoundingClientRect(); let v0 = 0, v1 = ta.clientHeight;
    if (b.top < t.bottom && b.bottom > t.top) { if (b.top + b.height / 2 > t.top + t.height / 2) v1 = Math.max(lh * 4, b.top - t.top - 6); else v0 = Math.min(v1 - lh * 4, b.bottom - t.top + 6); }
    const top = Math.min(...ys), bot = Math.max(...ys) + lh, h = v1 - v0;
    if (top < ta.scrollTop + v0 + 4 || bot + lh > ta.scrollTop + v1) ta.scrollTop = Math.max(0, bot - top + lh * 2 <= h ? (top + bot - h) / 2 - v0 : top - v0 - lh * 2);
    ta.scrollLeft = 0; redraw();
  }
  // プログラムの 色つきの 層 (#hl) の 中で、文字の 番号 a から b までが 画面の どこに あるか
  function codeRect(a, b) {
    const hl = $('hl'), w = document.createTreeWalker(hl, NodeFilter.SHOW_TEXT), r = document.createRange(); let n, pos = 0, ok = 0;
    while ((n = w.nextNode())) { const len = n.data.length; if (!ok && a < pos + len) { r.setStart(n, a - pos); ok = 1; } if (ok && b <= pos + len) { r.setEnd(n, b - pos); return r.getBoundingClientRect(); } pos += len; }
    return null;
  }
  // 線は 1 本ずつ、言葉から コードへ のびる (0.32 秒ずつ ずらす)。届いたら、コードの 枠と 点が 出る。のびて いる とちゅうで 描きなおしても、続きから
  function drawLinks() {
    let out = ''; const ed = document.querySelector('#edwrap .edc'), now = performance.now();
    if (on && links.length && ed && ed.offsetParent) { const e = ed.getBoundingClientRect(), bx = box.getBoundingClientRect();
      links.forEach((k, n) => {
        if (ta.value.substr(k.p, k.w.length) !== k.w) { if (writing) return; k.p = findIn(ta.value, k.w, 0); if (k.p < 0) return; }
        const m = say.querySelector(`mark[data-n="${n}"]`), c = codeRect(k.p, k.p + k.w.length);
        if (!m || !c || !c.width || c.top < e.top || c.bottom > e.bottom || c.left < e.left || c.right > e.right) return;
        if (c.bottom > bx.top && c.top < bx.bottom && c.right > bx.left && c.left < bx.right) return; // ふきだしの 下に かくれて いる
        if (!k.born) { k.born = Math.max(now, ...links.map(x => x.born ? x.born + 320 : 0)); chime(k.born - now, n); }
        const age = (now - k.born) / 1000;
        const a = m.getBoundingClientRect(), up = c.top < a.top, x1 = a.left + a.width / 2, y1 = up ? a.top : a.bottom, x2 = c.left + c.width / 2, y2 = up ? c.bottom + 4 : c.top - 4, my = (y1 + y2) / 2;
        const ln = age < .6 ? ` class="ln" pathLength="1" style="animation-delay:${-age}s"` : '', pop = age < .6 ? ` class="pop" style="animation-delay:${.28 - age}s"` : '';
        out += `<rect${pop} x="${c.left - 3}" y="${c.top - 2}" width="${c.width + 6}" height="${c.height + 4}" rx="4" fill="${HUE[n]}33" stroke="${HUE[n]}" stroke-width="2"/>` +
          `<path${ln} d="M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}" fill="none" stroke="${HUE[n]}" stroke-width="2.5" stroke-linecap="round"/><circle${pop} cx="${x2}" cy="${y2}" r="4" fill="${HUE[n]}"/>`; }); }
    svg.innerHTML = out;
  }
  // スクロールの あとは #hl の 位置が 直って から 描く (次の コマで)
  const redraw = () => { if (!rq) rq = requestAnimationFrame(() => { rq = 0; drawLinks(); }); };
  // 線が つながる ときの 音 (ピロリン。線 1 本ごとに 少しずつ 高く)
  const chime = (ms, n) => { const at = Math.max(0, ms) / 1000, f = Math.pow(1.122, n * 2); blip(880 * f, at + .05, .2, .045); blip(1320 * f, at + .26, .28, .045); };
  const finish = () => { clearInterval(sayT); box.classList.remove('saying');
    const ks = keys(STEPS[i], full); let html = '', last = 0;
    ks.forEach((k, n) => { if (k.at < last) return; html += esc(full.slice(last, k.at)) + `<mark data-n="${n}" style="background:${HUE[n]}">${esc(k.w)}</mark>`; last = k.at + k.w.length; });
    say.innerHTML = html + esc(full.slice(last)); links = ks; if (!writing) reveal(); redraw(); };
  function talk(text) { clearInterval(sayT); full = text; shown = 0; links = []; svg.innerHTML = ''; say.textContent = ''; box.classList.add('saying');
    sayT = setInterval(() => { shown++; say.textContent = full.slice(0, shown); if (shown % 2 === 1 && /\S/.test(full[shown - 1] || '')) blip(); if (shown >= full.length) finish(); }, 28); }
  say.onclick = () => { if (box.classList.contains('saying')) finish(); };
  // キャラが プログラムを 書く (前と 同じ ところは そのまま、ちがう ところから 1 文字ずつ)
  function type(text, done) {
    // 後ろが 同じ ところも そのまま のこし、ちがう まん中だけ 書く (書いて いる 行が 見える ように スクロール)
    const my = ++typing, from = ta.value; let n = 0, m = 0;
    while (n < from.length && n < text.length && from[n] === text[n]) n++;
    while (m < from.length - n && m < text.length - n && from[from.length - 1 - m] === text[text.length - 1 - m]) m++;
    const end = text.length - m, tail = text.slice(end), lh = parseFloat(getComputedStyle(ta).lineHeight) || 19.5;
    const follow = () => { const y = text.slice(0, n).split('\n').length * lh - lh + 10;
      if (y + lh * 2 > ta.scrollTop + ta.clientHeight) ta.scrollTop = y + lh * 3 - ta.clientHeight; else if (y < ta.scrollTop) ta.scrollTop = Math.max(0, y - lh); };
    setCode(text.slice(0, n) + tail); follow(); pose = 'type'; writing = true;
    const step = () => { if (my !== typing) return; if (n >= end) { pose = 'talk'; writing = false; reveal(); done && done(); return; } n = Math.min(end, n + (text[n] === ' ' ? 2 : 1)); setCode(text.slice(0, n) + tail); follow(); if (links.length) redraw(); later(step, text[n - 1] === '\n' ? 90 : 14); };
    later(step, 400);
  }
  function go(n) {
    clear(); i = Math.max(0, Math.min(STEPS.length - 1, n)); const s = STEPS[i];
    if (narrow()) window.edSub && edSub(s.at === '#cv' || s.at === '#menub' ? 'run' : 'ed');
    pose = s.pose || 'talk'; talk(W(s.t, s.en));
    box.querySelector('.tour-n').textContent = (i + 1) + ' / ' + STEPS.length;
    backB.hidden = i === 0 || !!s.end; nextB.disabled = false; seen = runs();
    nextB.textContent = s.end ? W('おわる', 'Finish') : s.wait ? (s.mine ? W('とばす', 'Skip') : W('かわりに おして', 'Press it for me')) : i === 0 ? W('うん、はじめる！', 'OK, let’s go!') : s.at === '#cv' ? W('できた！ つぎへ', 'Done! Next') : W('うん、つぎへ', 'OK, next');
    box.classList.toggle('end', !!s.end);
    let want = null; for (let k = 0; k <= i; k++) if (STEPS[k].code || STEPS[k].pre) want = STEPS[k].code || STEPS[k].pre;
    const mineAt = STEPS.findIndex(x => x.mine);
    if (s.code) type(s.code);
    else if (want !== null && (mineAt < 0 || i < mineAt) && ta.value !== want) setCode(want);
    const t = s.at && document.querySelector(s.at); if (t && t.offsetParent) t.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    place(); later(place, 350); later(place, 800);
    if (s.wait) { const my = typing, w = () => { if (my !== typing || !on) return; if (runs() > seen) later(() => go(i + 1), 500); else later(w, 80); }; w(); }
  }
  function stop(keep) {
    clear(); clearInterval(sayT); on = false; links = []; hole.remove(); box.remove(); svg.remove(); svg.innerHTML = ''; document.body.classList.remove('tour-on');
    if (!keep && ta.value !== orig) setCode(orig);
  }
  box.onclick = e => { const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, s = STEPS[i];
    if (a === 'quit') stop(false);
    else if (a === 'back') go(i - 1);
    else if (a === 'keep') stop(true);
    else if (a === 'more') { const n = NEXTC[name]; stop(true); if (n) start(n[0]); }
    else if (s.end) stop(false);
    else if (s.wait && !s.mine) { nextB.disabled = true; clear(); const c = STEPS.slice(0, i + 1).reverse().find(x => x.code); if (c) setCode(c.code); $('go2').click(); later(() => go(i + 1), 500); }
    else go(i + 1); };
  function start(which) {
    if (on) return; name = COURSE[which] ? which : 'basic'; STEPS = COURSE[name];
    if (window.tab) tab('make', true);
    box.classList.toggle('c-more', !!NEXTC[name]); if (NEXTC[name]) box.querySelector('[data-a=more]').textContent = W(NEXTC[name][1], NEXTC[name][2]);
    on = true; orig = ta.value; document.body.append(hole, box, svg); document.body.classList.add('tour-on');
    setCode(''); go(0);
  }
  window.RE8TOUR = start;
  setInterval(() => { if (on) { tick++; draw(); } }, 320);
  addEventListener('scroll', place, true); addEventListener('resize', place);
  ta.addEventListener('input', () => { if (on && links.length) redraw(); });
  // 編集 / 画面の 切りかえ (スマホ) などで 枠が 出たり 消えたり したら 描きなおす
  if (window.ResizeObserver) new ResizeObserver(() => { if (on) redraw(); }).observe($('edwrap'));
  document.addEventListener('keydown', e => { if (on && e.key === 'Escape') stop(false); });
  const menu = $('tourmenu'); if (menu) menu.onclick = e => { const b = e.target.closest('[data-c]'); if (b) { menu.hidden = true; $('tourbtn').setAttribute('aria-expanded', 'false'); if (on) stop(false); start(b.dataset.c); } };
  document.addEventListener('click', e => { const a = e.target.closest('[data-tour]'); if (a) { e.preventDefault(); if (on) stop(false); start(a.dataset.tour); } });
  const q = new URLSearchParams(location.search).get('tour'); if (q !== null) setTimeout(() => start(q === 'game' || q === '2' || q === 'mid' ? 'mid' : q === '3' || q === 'adv' ? 'adv' : 'basic'), 900);
})();
