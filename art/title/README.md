# タイトル背景の素材

`strait.png` は組み込みの画像生成で制作した原画です。タイトルと操作ボタンはHTMLで重ねます。

配信用WebPを再生成するときは、Node.js 24 と Sharp 0.35.6 を用意し、リポジトリのルートから次を実行します。

```sh
node -e "require('sharp')('art/title/strait.png').resize({width:960}).webp({quality:82,effort:6}).toFile('public/assets/title-strait.webp')"
```

## 生成プロンプト

Use case: stylized-concept. Create original key art for the menu of an indie Japanese turn-based tactics game named Smartphone Wars. Portrait 2:3 cinematic game environment painting, no text or interface, no logos or national flags. A fictional island strait at early dawn. In the lower middle a rocky headland with a compact armored vehicle in three-quarter silhouette, a destroyer with a curving white wake on the left of the strait, and two swept-wing fighter aircraft as clear silhouettes crossing the bright gap in the clouds above the horizon. Strong dramatic depth, cool ocean teal, deep slate navy and amber sunlight, modern semi-realistic video game matte painting, deliberate readable silhouettes. All focal subjects within the central 75 percent vertically between 25 and 69 percent, keep the upper fifth calmly dark for a title and bottom quarter dark and low-detail for buttons. Atmospheric film grain, convincing water, no people, no gunfire, no explosions, no letters, no watermark.
