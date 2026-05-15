const express = require('express');
const multer = require('multer');
const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');
const fs = require('fs');

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

app.use(express.json());
app.use(express.static(__dirname));

app.post('/api/estimate', upload.single('image'), async (req, res) => {
  try {
    const apiKey = req.headers['x-api-key'];
    if (!apiKey) return res.status(400).json({ error: '請輸入 Claude API Key' });

    const { length, width, height, notes } = req.body;
    if (!req.file) return res.status(400).json({ error: '請上傳圖片' });
    if (!length || !width || !height || isNaN(length) || isNaN(width) || isNaN(height))
      return res.status(400).json({ error: '請輸入有效的長、寬、高尺寸' });

    const l = Number(length), w = Number(width), h = Number(height);
    const floorM2 = (l * w / 10000).toFixed(2);
    const cai = (l * w / 918.09).toFixed(1);
    const wallM2 = ((l * h * 2 + w * h * 2) / 10000).toFixed(2);
    const ceilM2 = floorM2;

    const client = new Anthropic({ apiKey });
    const imageBase64 = req.file.buffer.toString('base64');
    const mediaType = req.file.mimetype;

    const prompt = `你是一位台灣專業的室內裝潢估價師，擁有豐富的工程報價經驗。

請根據以下資訊提供詳細的裝潢工程估價：
- 空間尺寸：長 ${l} 公分 × 寬 ${w} 公分 × 高 ${h} 公分
- 地板面積：${floorM2} m²（約 ${cai} 才）
- 牆壁總面積：${wallM2} m²
- 天花板面積：${ceilM2} m²
- 備註說明：${notes || '無'}
- 圖片：（如上所示，請仔細觀察空間現況、格局、需要施工的項目）

請分析圖片中的空間，判斷可能需要的裝潢工程項目，並提供台灣市場行情的估價。

請以以下格式回覆（使用繁體中文）：

## 空間分析
（描述圖片中的空間現況、格局特色、施工重點）

## 建議工程項目與估價

| 工程項目 | 單位 | 數量 | 單價（元） | 小計（元） |
|---------|------|------|-----------|-----------|
| （項目）| （坪/式/才）| （數字）| （金額）| （金額）|

## 費用總計
- **工程費用**：NT$ （金額）
- **設計費（10%）**：NT$ （金額）
- **預備金（5%）**：NT$ （金額）
- ****估價總額：NT$ （金額）**

## 施工建議
（3-5點重要施工注意事項或建議）

## 免責聲明
本估價僅供參考，實際費用依現場丈量及各廠商報價為準，建議至少比較3家廠商報價。`;

    const response = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 2000,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: mediaType, data: imageBase64 }
            },
            { type: 'text', text: prompt }
          ]
        }
      ]
    });

    res.json({ result: response.content[0].text });
  } catch (err) {
    if (err.status === 401) return res.status(401).json({ error: 'API Key 無效，請確認後重試' });
    if (err.status === 429) return res.status(429).json({ error: '請求太頻繁，請稍後再試' });
    console.error(err);
    res.status(500).json({ error: err.message || '估價失敗，請重試' });
  }
});

const PORT = process.env.PORT || 3838;
app.listen(PORT, () => {
  console.log(`\n✅ AI 估價工具已啟動！`);
  console.log(`➡  請在瀏覽器開啟：http://localhost:${PORT}`);
  console.log(`\n按 Ctrl+C 可關閉程式\n`);

  if (!process.env.PORT) {
    const { exec } = require('child_process');
    setTimeout(() => exec(`start http://localhost:${PORT}`), 1000);
  }
});
