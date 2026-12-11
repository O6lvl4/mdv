# 使える記法の見本

mdv は、GitHub で読むときと同じ記法を表示します。右上の歯車から、テーマやフォントを変えられます。

## 文字

**太字**、*斜体*、~~取り消し~~、`コード`、<kbd>⌘</kbd>+<kbd>K</kbd>、H<sub>2</sub>O、x<sup>2</sup>、:sparkles: :rocket:

色のコードには見本が付きます: `#0969DA` `rgb(163, 190, 140)`

脚注[^1]も、[リンク](https://github.com/O6lvl4/mdv)も、<https://github.com> のような URL も使えます。

[^1]: 脚注はここに集まります。矢印で元の場所に戻れます。

## 引用と注意書き

> 引用です。
>
> > 引用の中の引用です。

> [!NOTE]
> 補足です。

> [!TIP]
> ヒントです。

> [!IMPORTANT]
> 重要なことです。

> [!WARNING]
> 警告です。

> [!CAUTION]
> 注意です。

## 一覧

- [x] 済んだこと
- [ ] これからすること
  - 入れ子にもできます

1. 最初
2. 次
3. 最後

## 表

| 項目 | 既定 | 説明 |
| --- | ---: | --- |
| `limit` | 3 | 打ち切るまでの回数 |
| `wait` | 500 | 待つ時間（ミリ秒） |

## コード

```typescript
// 失敗したら待ち時間を延ばして、もう一度試す
export const retry = async <T>(job: () => Promise<T>, limit = 3): Promise<T> => {
  for (let i = 0; i !== limit; i += 1) {
    if (i >= 1) await sleep(500 * 2 ** i);
  }
  throw new Error(`失敗: ${limit} 回`);
};
```

```diff
- const limit = 1;
+ const limit = 3;
```

```
┌──────────┬────────┐
│ 名前     │ 状態   │
├──────────┼────────┤
│ 採点     │ 完了   │
└──────────┴────────┘
```

## 数式

文の中に $e^{i\pi} + 1 = 0$ と書けます。

$$
\int_{-\infty}^{\infty} e^{-x^2}\,dx = \sqrt{\pi}
$$

## 図

```mermaid
flowchart LR
  A[ファイルを開く] --> B{フォルダ?}
  B -->|はい| C[リンクもたどれる]
  B -->|いいえ| D[1つだけ読む]
```

```mermaid
sequenceDiagram
  participant E as エディタ
  participant F as ファイル
  participant M as mdv
  E->>F: 保存する
  M->>F: 変わったか見る
  F-->>M: 新しい中身
  M->>M: 描き直す
```

## 地図と立体

地図は形だけを描きます。背景の地図は読み込みません。

```geojson
{"type":"FeatureCollection","features":[
  {"type":"Feature","properties":{"name":"東京"},"geometry":{"type":"Point","coordinates":[139.77,35.68]}},
  {"type":"Feature","properties":{"name":"大阪"},"geometry":{"type":"Point","coordinates":[135.5,34.7]}},
  {"type":"Feature","properties":{"name":"2つを結ぶ線"},"geometry":{"type":"LineString","coordinates":[[139.77,35.68],[136.88,35.17],[135.76,34.99],[135.5,34.7]]}}
]}
```

立体はドラッグで回せます。

```stl
solid pyramid
facet normal 0 0 0
outer loop
vertex 0 0 0
vertex 1 0 0
vertex 0.5 0.9 0
endloop
endfacet
facet normal 0 0 0
outer loop
vertex 0 0 0
vertex 1 0 0
vertex 0.5 0.3 0.9
endloop
endfacet
facet normal 0 0 0
outer loop
vertex 1 0 0
vertex 0.5 0.9 0
vertex 0.5 0.3 0.9
endloop
endfacet
facet normal 0 0 0
outer loop
vertex 0.5 0.9 0
vertex 0 0 0
vertex 0.5 0.3 0.9
endloop
endfacet
endsolid pyramid
```

<details>
<summary>折りたたみ</summary>

中でも **Markdown** が使えます。

</details>
