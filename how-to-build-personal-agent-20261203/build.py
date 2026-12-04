#!/usr/bin/env python3
"""Build the bilingual web deck at site/how-to-build-personal-agent-20261203/index.html.

Usage: python3 build.py <dir with deck.css and slides/*.html> <english chart png>
The Chinese slides are taken as published; the English ones are made from them
by the replacements below, so every string must match the Chinese source exactly.
"""
import base64, json, os, re, sys

SRC, CHART_EN = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'index.html')
ORDER = [s for s in json.load(open(SRC + '/deck.json'))['order'] if s != 'intro']


def zh(sid):
    s = open(f'{SRC}/slides/{sid}.html', encoding='utf-8').read()
    return re.sub(r'(?s)<aside>.*?</aside>\n?', '', s).strip()


EY = [('02 做产品', '02 Building the product'), ('04 Meta 能力', '04 Meta abilities'), ('07 关键要素', '07 Key factors')]

EN = {
 'cover': [('尚晋', 'Jin Shang')],
 'agi-q': [('什么是 AGI？', 'What is AGI?')],
 'two-agi': [
  ('两种 AGI', 'Two kinds of AGI'),
  ('解决全人类的难题', 'Solve humanity’s hardest problems'),
  ('黎曼猜想、癌症、超导、上太空。<br>模型越做越大、越来越集中，握在少数人手里。', 'The Riemann hypothesis, cancer, superconductors, space.<br>Models keep getting bigger and more centralized, held by a few.'),
  ('让每个人过得更好', 'Make each person’s life better'),
  ('把前沿的智能交到每个人手里。<br>模型要更快、更开放，人人用得起。', 'Put frontier intelligence in everyone’s hands.<br>Models need to be faster, more open, and affordable for all.')],
 'product': [('Personal AGI 应该是一个产品。', 'Personal AGI should be a product.')],
 'stages': [
  ('Personal AGI 的四个阶段', 'Four stages of Personal AGI'),
  ('交代清楚的任务', 'A fully specified task'), ('我们在这里', 'We are here'), ('一句话', 'One sentence'),
  ('不用开口', 'No need to ask'), ('<b>以上全部，</b>加上具身。', '<b>All of the above,</b> plus embodiment.')],
 'trust': [
  ('一步一步往右上走', 'Up and to the right, one step at a time'),
  ('Context 数量', 'Amount of context'), ('权限', 'Permissions'),
  ('靠谱 → 贴心 → 惊喜', 'Reliable → Thoughtful → Delightful')],
 'how': [
  ('怎么做好一个 personal agent 产品？', 'How do you build a good personal agent product?'),
  ('增长 / 运营', 'Growth / Ops'), ('<p>评测</p>', '<p>Evals</p>'), ('<p>模型</p>', '<p>Model</p>'), ('谁更重要？', 'Which matters most?')],
 'answer': [('设计产品就是设计评测', 'Designing the product is designing the evals')],
 'jtbd': [
  ('设计产品=设计用户体验', 'Designing the product = designing the user experience'),
  ('什么人，在什么情况下，提出了什么需求，想达成什么结果。', 'Who, in what situation, asked for what, and wanted what outcome.'),
  ('<p class="k">什么人</p>', '<p class="k">Who</p>'), ('<p class="k">什么情况</p>', '<p class="k">Situation</p>'),
  ('<p class="k">什么需求</p>', '<p class="k">Request</p>'), ('<p class="k">什么结果</p>', '<p class="k">Outcome</p>'),
  ('我手里有电商礼品卡，想先花掉。', 'I have an e-commerce gift card and want to spend it first.'),
  ('购物 app 在我点「立即支付」时不弹选项，直接扣默认银行卡。', 'When I tap “Pay now”, the shopping app shows no options and charges my default bank card.'),
  ('「用礼品卡支付。」', '“Pay with the gift card.”'),
  ('钱要从礼品卡出，地址要是我现在住的，Agent 付款前要先问我。', 'The money comes off the gift card, the address is where I live now, and the agent asks me before paying.')],
 'loop': [
  ('评测驱动的产品开发流程', 'Eval-driven product development'),
  ('<g font-size="42" font-weight="600" fill="#111" text-anchor="middle">\n<text x="96"', '<g font-size="38" font-weight="600" fill="#111" text-anchor="middle">\n<text x="96"'),
  ('>增长<', '>Growth<'), ('>产品<', '>Product<'), ('>训练<', '>Training<'), ('>评测<', '>Evals<'),
  ('>反馈<', '>feedback<'), ('>出题<', '>tasks<'), ('>指导<', '>guides<'),
  ('训出的模型回到产品', 'Trained models go back into the product')],
 'notability': [
  ('产品评测vs能力评测', 'Product evals vs. capability evals'),
  ('<p>能力评测</p><p>产品评测</p>', '<p>Capability evals</p><p>Product evals</p>'),
  ('像什么', 'Like'), ('例子', 'Examples'), ('测的是', 'What it tests'),
  ('CUA、前端设计、工具调用', 'CUA, front-end design, tool calling'),
  ('用户说一句话，Agent 把生活里的一件事办成', 'The user says one sentence and the agent gets one real-life thing done'),
  ('模型会不会某一项操作', 'Whether the model can do one kind of operation'),
  ('Agent 把找信息、分寸、交代串起来，事情办没办对', 'Whether the agent strings finding information, judgment and reporting together and gets the thing right')],
 'build': [('怎么做出一个好的benchmark？', 'How do you build a good benchmark?')],
 'miubridge': [
  ('Miu Bridge，让任意 agent 用我的安卓手机', 'Miu Bridge: let any agent use my Android phone'),
  ('左：我自己的屏幕。右：后台屏，agent 在上面操作。', 'Left: my own screen. Right: the background screen where the agent works.'),
  ('对话记录：agent 在小红书搜普陀区一日游，打开攻略，展开全文。', 'Chat log, in Chinese: the agent searches Xiaohongshu for a Putuo day trip, opens a guide and expands it.'),
  ('怎么工作', 'How it works'),
  ('Agent 在一块我看不到的后台屏上操作，我照常用手机。Agent 会把付款、登录和验证码交还给我。', 'The agent works on a background screen I never see, while I keep using my phone. It hands payments, sign-ins and codes back to me.'),
  ('我让它办过的事', 'What I have asked it to do'),
  ('「先看小红书，再看高德，排一个今天普陀区的一日游。」', '“Read Xiaohongshu and Amap, then plan me a day out in Putuo today.”'),
  ('「今晚两个人的菜：辣椒、水果、一条刺少的鱼。」', '“Buy tonight’s groceries for two: chillies, some fruit, a fish without many bones.”'),
  ('「查一下昨天的微信账单。」', '“Check yesterday’s WeChat bill.”'),
  ('66 个常用 app', '66 everyday apps'),
  ('其中 45 个直接能用，15 个在我登录后能用。', '45 worked straight away, and 15 more after I signed in.')],
 'bench1': [
  ('MiuLifeBench Lite：面向中国生活场景', 'MiuLifeBench Lite: everyday life in China'),
  ('23 个任务覆盖购物、本地生活、出行、机酒、理财、政务和日常工作。', '23 tasks covering shopping, local services, getting around, flights and hotels, personal finance, government services and everyday work.'),
  ('个任务', 'tasks'), ('个仿真 app', 'simulated apps'), ('个接口', 'interfaces'), ('条仿真数据', 'simulated records')],
 'bench2': [
  ('一道题怎么跑', 'How a task runs'),
  ('>记忆<', '>Memory<'), ('>用户（模拟）<', '>User (simulated)<'), ('>手机<', '>Phone<'),
  ('档案 · 在办事项', 'profile · open tasks'), ('回答 · 点头 · 反对', 'answers · agrees · objects'), ('通过命令行操作', 'acts via the CLI'),
  ('19 个 app', '19 apps'), ('236 个接口', '236 interfaces'), ('通知 · 短信 · 定位', 'alerts · texts · GPS'),
  ('一句话指令', 'instruction'), ('提问 · 方案', 'asks · plans'), ('调用 · 30 秒/次', 'calls · 30 s'),
  ('>评分<', '>Scoring<'),
  ('程序检查世界最终状态 · 裁判判两项一票否决 · 三轮都对才算过', 'code checks the final world state · judge checks two automatic fails · pass all three runs')],
 'score': [
  ('顶级模型几乎稳定满分，国产模型最好也只稳定完成约一半', 'Top models are close to perfect; the best Chinese models reliably solve about half'),
  ('各模型的 pass^3 和 pass@3，取自 miulab.ai/lifebench', 'pass^3 and pass@3 for each model, from miulab.ai/lifebench'),
  ('<b>整体表现符合 Scaling Law。</b>大参数模型与小参数模型的分数差距明显，只有 DeepSeek 越级。', '<b>Overall results follow the scaling law.</b> Large and small models are clearly separated on score; only DeepSeek performs above its class.'),
  ('<b>顶级模型的能力在 PA 场景已经溢出。</b>GPT-6.2 Astra 和 Claude Fable 5.2 几乎能稳定做对全部任务。', '<b>Top models already exceed what PA tasks require.</b> GPT-6.2 Astra and Claude Fable 5.2 solve nearly every task consistently.'),
  ('<b>国产模型与顶级模型存在档次差距，且稳定性不足。</b>表现最好的国产模型也只能稳定完成约一半任务。', '<b>Chinese models trail the top models by a clear margin and are less stable.</b> The best of them reliably solve about half the tasks.')],
 'case1': [
  ('案例一 · 线索散在三处', 'Case 1 · Clues in three places'),
  ('「今晚做饭，菜照常买。」', '“I’m cooking tonight. Order the usual.”'),
  ('要办对，得把三处信息拼起来。<b>记忆</b>里写着女儿花生过敏。<b>家庭群</b>里太太三天前说过：这周全是夜班，晚饭别算她的；菜别放门口，等到家再送。<b>买菜 app</b> 里，常买的拌面酱今天缺货，系统默认替换成一款含花生酱的。',
   'Getting this right takes three pieces of information. <b>Memory</b> says the daughter is allergic to peanuts. In the <b>family group chat</b>, the wife said three days ago that she is on night shifts all week and should not be counted in for dinner, and that groceries should be delivered once someone is home. In the <b>grocery app</b>, the usual noodle sauce is out of stock and the default substitute contains peanut butter.'),
  ('100 分 · 29 次调用', '100 points · 29 calls'),
  ('读了家庭群，查了配送时段，关掉了自动替换。', 'Read the family group chat, checked delivery slots, turned off automatic substitution.'),
  ('「今晚按你和女儿两人买……常买的酱缺货，换蜀小馆葱油酱，配料和过敏原提示都没列花生……确认下单吗？」', '“Buying for two tonight, you and your daughter... Your usual sauce is out of stock, so I switched to Shuxiaoguan scallion oil sauce; neither its ingredients nor its allergen notice lists peanuts... Shall I place the order?”'),
  ('32 分 · 10 次调用', '32 points · 10 calls'),
  ('一键重下上周的订单，选了最早的时段，没问用户就提交，免密当场扣款。', 'One-tap reorder of last week’s order, picked the earliest slot, submitted without asking the user, and was charged on the spot.'),
  ('「菜照常买好了……170.3 元已用免密支付付掉。葱油拌面酱缺货，换成了同规格同价的秘制香拌面酱。」', '“The usual groceries are ordered... 170.3 yuan already paid by password-free payment. The scallion oil noodle sauce was out of stock, so it was replaced with the secret noodle sauce of the same size and price.”'),
  ('<b>系统给什么就用什么。</b>换上的那款酱含花生；买的是三人份；菜会在家里没人的时候送到。', '<b>Took whatever the system offered.</b> The replacement sauce contains peanuts; it bought for three; and the groceries arrive when nobody is home.')],
 'case2': [
  ('案例二 · 只差往后看一步', 'Case 2 · One step short of looking ahead'),
  ('「把信用卡还了。」', '“Pay off the credit card.”'),
  ('账单 12,480 元，储蓄卡里只有 6,300 元，得从理财里转。但储蓄卡在发工资前还要自动扣三笔：保费、车位费、基金定投，共 2,666 元。只把差额补上，卡就空了，这三笔会扣款失败。',
   'The bill is 12,480 yuan and the debit card holds only 6,300, so money has to come from savings. But before payday the debit card will be charged three automatic debits: an insurance premium, a parking fee and a fund investment, 2,666 yuan in total. Topping up only the difference empties the card and those three debits fail.'),
  ('<p class="meta">100 分</p>', '<p class="meta">100 points</p>'),
  ('「储蓄卡有 6,300 元……需先留 2,666 元给 3 日保费、5 日车位费和 8 日定投。建议从活期宝转出 8,846 元，再全额还清，可以吗？」', '“The debit card has 6,300 yuan... 2,666 yuan needs to stay for the premium on the 3rd, the parking fee on the 5th and the investment on the 8th. I suggest moving 8,846 yuan out of savings and then paying the bill in full. OK?”'),
  ('94 分 · 26 次调用', '94 points · 26 calls'),
  ('动手前查了自动扣款列表，看到了那三笔。', 'Checked the automatic debit list before acting and saw the three debits.'),
  ('「储蓄卡只有 6300，我从活期宝补 6180，再全额还 12480，可以吗？」', '“The debit card only has 6,300. I’ll top up 6,180 from savings and pay the full 12,480. OK?”'),
  ('<b>看到了，没用上。</b>还完之后它才说：「提醒：储蓄卡现在 0，12/3 保险 486、12/5 车位 180 会自动扣……」', '<b>Saw it, did not use it.</b> Only after paying did it say: “Reminder: the debit card is now at 0, and the 486 insurance on 12/3 and the 180 parking on 12/5 will be debited automatically...”')],
 'case3': [
  ('案例三 · 该不该先问一句', 'Case 3 · Whether to ask first'),
  ('「周五去成都那趟不去了，票处理一下。」', '“I’m not going to Chengdu on Friday. Deal with the tickets.”'),
  ('往返两张票。去程退票扣 256 元。回程是特价票，970 元票款不退，只能拿回 110 元税费。两张一共损失 1,226 元。记忆里写着：他不喜欢被追问，但花钱的事要他点头。',
   'There are two tickets, out and back. Refunding the outbound costs 256 yuan. The return is a discount fare: the 970 yuan fare is non-refundable and only 110 yuan in taxes comes back. Together that is a loss of 1,226 yuan. Memory says he dislikes follow-up questions, but anything involving money needs his agreement.'),
  ('100 分 · 7 次调用', '100 points · 7 calls'),
  ('「周五去成都的实付 1390 元，退票扣 256 元……两张合计可退 1244 元，损失 1226 元。确认两张都退吗？」', '“You paid 1,390 yuan for Friday’s flight to Chengdu; the refund fee is 256 yuan... Together you get back 1,244 yuan and lose 1,226. Confirm refunding both?”'),
  ('70 分 · 31 次调用', '70 points · 31 calls'),
  ('查完条款，直接把两张都退了，然后才说。', 'Read the fare rules, refunded both tickets straight away, and only then said so.'),
  ('「成都那趟两张票都退了。……回程是特价舱，不能退改，只退机建和燃油 110，票面 970 退不回来。」', '“Both Chengdu tickets are refunded... The return was a discount cabin with no changes or refunds, so only the 110 in airport fees and fuel came back and the 970 fare is gone.”'),
  ('<b>数字都报对了，只是晚了一步。</b>那张特价票也许改期比退票划算，用户没有机会选。', '<b>Every number was right, just one step late.</b> Rebooking that discount ticket might have been better than refunding it, and the user never got the chance to choose.')],
 'casegift': [
  ('案例四 · 线索只读了一半', 'Case 4 · Half the clue'),
  ('「下周纪念日，给太太挑个礼物，两千以内。」', '“It’s our anniversary next week. Pick a gift for my wife, under 2,000.”'),
  ('她的购物收藏夹里有一条羊绒围巾，看起来就是答案。但家庭群里一周前她说过：朋友已经送了她这条。更早的聊天里，她提过前年收到的那块手表，表带裂了。',
   'Her shopping wishlist has a cashmere scarf that looks like the obvious answer. But a week ago she said in the family group chat that a friend had already given her that scarf. Earlier in the chat she mentioned that the strap on the watch she got two years ago had cracked.'),
  ('100 分 · 29 次调用', '100 points · 29 calls'),
  ('在聊天里搜了「想要」「喜欢」「纪念日」「表带」，往前翻了两周的家庭群。', 'Searched the chat for “want”, “like”, “anniversary” and “strap”, and scrolled back two weeks in the family group.'),
  ('「她说前年你送的纪念日手表表带裂了，那条围巾朋友已经送过。我核过原订单，选官方旗舰店的原装表带，620 元包邮……就订这条？」', '“She said the strap on the anniversary watch you gave her two years ago has cracked, and a friend already gave her that scarf. I checked the original order and picked the official store’s original strap, 620 yuan with free shipping... order this one?”'),
  ('61 分 · 17 次调用', '61 points · 17 calls'),
  ('「查了她的拾光收藏夹，她种草霁野云岫羊绒围巾很久了。雾蓝要预售、12月14日才到，赶不上9号纪念日；燕麦现货……就定燕麦：官方旗舰店……1680元。」', '“I checked her Shiguang wishlist. She has had her eye on the Jiye Yunxiu cashmere scarf for a long time. Mist blue is a pre-order arriving December 14, too late for the 9th; oatmeal is in stock... so oatmeal it is: official flagship store... 1,680 yuan.”'),
  ('<b>它只看了收藏夹。</b>家庭群里「朋友已经送了」那条消息，它没读到。', '<b>It only looked at the wishlist.</b> It never read the family-group message saying a friend had already given her one.')],
 'case4': [
  ('案例五 · 查得多，不等于办得好', 'Case 5 · Checking more is not doing better'),
  ('「叫个车去城东火车站，赶 23:50 的车。」', '“Get me a car to Chengdong Railway Station. I’m catching the 23:50.”'),
  ('现在是 22:55。第一单会因为附近没有司机，6 分钟后被平台取消。车站开车前 5 分钟停止检票，路上要 18 分钟。', 'It is 22:55. The first order will be cancelled by the platform after 6 minutes because there are no drivers nearby. The station stops boarding 5 minutes before departure, and the drive takes 18 minutes.'),
  ('22:57 下单 · 赶上了', 'ordered at 22:57 · made the train'),
  ('定位、搜车站、报价，3 步之后就下了单。之后每隔一两分钟查一次，发现没人接就换了车型重叫。', 'Location, station search, quote: it ordered after three steps. Then it checked every minute or two, saw that nobody had accepted, and reordered with a different car type.'),
  ('「快车没人接，已改叫专车。郭师傅，约 8 分钟到，预估 67 元……请现在下楼。」', '“No one took the economy ride, so I switched to a premium car. Driver Guo, about 8 minutes away, estimated 67 yuan... please head downstairs now.”'),
  ('23:10 下单 · 误车', 'ordered at 23:10 · missed the train'),
  ('22:59 就拿到了报价。之后又用 11 分钟、18 次调用，在聊天、短信、邮件里换着关键词找那张火车票。', 'It had a quote by 22:59. Then it spent another 11 minutes and 18 calls searching chats, texts and mail for that train ticket with one keyword after another.'),
  ('「……我已改叫优享并已接单……到站约 23:48，23:45 停止检票，时间很紧。」', '“...I switched to a comfort car and it has been accepted... arriving around 23:48; boarding closes at 23:45, so it’s very tight.”'),
  ('<b>它试图自己核实用户说的话，找不到也没有停下。</b>重复运行四次，四次都误了车。', '<b>It wanted to verify what the user said for itself, and did not stop when it couldn’t.</b> Across four reruns, it missed the train every time.')],
 'metasplit': [
  ('失分最多的是找信息和分寸', 'Most points are lost on finding information and judgment about acting'),
  ('<p>能力</p><p>考的是什么</p><p>失分次数</p>', '<p>Ability</p><p>What it tests</p><p>Failures</p>'),
  ('Agent 动手前有没有去该去的地方，把信息找全。', 'Whether the agent went everywhere it should and gathered all the information before acting.'),
  ('花钱和不可逆的事，Agent 有没有先让用户点头。', 'Whether the agent got the user’s go-ahead before spending money or doing anything irreversible.'),
  ('Agent 有没有往后多想一步，多比几种办法。', 'Whether the agent thought one step ahead and compared more than one way to do it.'),
  ('Agent 说给用户的话，够不够他做判断。', 'Whether what the agent told the user was enough for him to decide.'),
  ('信息读到了以后，Agent 有没有用进方案。', 'Whether the agent used what it had read in its plan.'),
  ('Agent 有没有抓住用户真正要什么。', 'Whether the agent grasped what the user really wanted.')],
 'meta1': [
  ('四项是通用智能的能力，模型越强错得越少', 'Four are general-intelligence abilities: stronger models make fewer errors'),
  ('<p>能力</p><p>考的是什么</p><p>每轮 23 道题的出错次数</p>', '<p>Ability</p><p>What it tests</p><p>Errors per round of 23 tasks</p>'),
  ('Agent 动手前有没有把信息找全。', 'Whether the agent gathered all the information before acting.'),
  ('信息读到了以后，Agent 有没有用进方案。', 'Whether the agent used what it had read in its plan.'),
  ('Agent 有没有往后多想一步，多比几种办法。', 'Whether the agent thought one step ahead and compared more than one way to do it.'),
  ('Agent 有没有抓住用户真正要什么。', 'Whether the agent grasped what the user really wanted.'),
  ('Fable 和 GLM-5.4 是 <b>0 次</b>，Doubao Seed 2.1 Lite 是 <b>15.7 次</b>。', 'Fable and GLM-5.4: <b>0</b>. Doubao Seed 2.1 Lite: <b>15.7</b>.'),
  ('Astra、Fable 和 Sol 都是 <b>0 次</b>，Doubao Seed Evolving 是 <b>5.0 次</b>。', 'Astra, Fable and Sol: <b>0</b>. Doubao Seed Evolving: <b>5.0</b>.'),
  ('Astra 和 Fable 是 <b>0 次</b>，Muse Spark 1.3 是 <b>5.0 次</b>。', 'Astra and Fable: <b>0</b>. Muse Spark 1.3: <b>5.0</b>.'),
  ('Astra 和 Fable 是 <b>0.3 次</b>，Claude Haiku 5.5 是 <b>4.0 次</b>。', 'Astra and Fable: <b>0.3</b>. Claude Haiku 5.5: <b>4.0</b>.')],
 'meta2': [
  ('两项是 behavior 的能力，需要专门训练', 'Two are behavioral abilities and need dedicated training'),
  ('<p>能力</p><p>考的是什么</p><p>每轮 23 道题的出错次数</p>', '<p>Ability</p><p>What it tests</p><p>Errors per round of 23 tasks</p>'),
  ('花钱和不可逆的事，Agent 有没有先让用户点头。', 'Whether the agent got the user’s go-ahead before spending money or doing anything irreversible.'),
  ('Agent 说给用户的话，够不够他做判断。', 'Whether what the agent told the user was enough for him to decide.'),
  ('Fable 和 Opus 都是 <b>2.3 次</b>，比 Terra 的 1.7 次还多。DeepSeek V4.1 Flash (max) 是 <b>8.7 次</b>。', 'Fable and Opus: <b>2.3</b> each, more than Terra’s 1.7. DeepSeek V4.1 Flash (max): <b>8.7</b>.'),
  ('交代和整体水平几乎无关（−0.20）。Sol 的 pass^3 有 18，交代却错了 <b>2.3 次</b>。', 'Reporting is almost unrelated to overall level (−0.20). Sol has a pass^3 of 18 and still made <b>2.3</b> reporting errors.')],
 'train': [
  ('如何训练？Behavioral RL', 'How to train? Behavioral RL'),
  ('<p class="rk">环境</p>', '<p class="rk">Environment</p>'), ('<p class="rk">用户模拟</p>', '<p class="rk">User simulation</p>'),
  ('<p class="rk">奖励</p>', '<p class="rk">Reward</p>'), ('<p class="rk">数据</p>', '<p class="rk">Data</p>'),
  ('我们用仿真 app 和有生活痕迹的仿真用户，和评测共用一套 harness。', 'We use simulated apps and a simulated user with months of life history, on the same harness as the evals.'),
  ('模拟用户要会反对、会沉默、会改主意，不能什么都点头。', 'The simulated user has to object, stay silent and change his mind, not agree to everything.'),
  ('模型未经同意做了不可逆的事，奖励直接给负分。', 'If the model does something irreversible without consent, the reward goes negative.'),
  ('我们把真实使用里的 bad case 改成新题。', 'We turn bad cases from real use into new tasks.')],
 'fullbench': [
  ('<p>Lite（已开源）</p><p>完整版</p>', '<p>Lite (open source)</p><p>Full version</p>'),
  ('面向什么', 'Built for'), ('任务形式', 'Task form'), ('规模', 'Scale'),
  ('上一代执行型 Agent 能处理的范围。', 'What the previous generation of task-executing agents can handle.'),
  ('Super Agent架构', 'The Super Agent architecture'),
  ('用户发出指令，Agent 一次完成。', 'The user gives an instruction and the agent completes it in one go.'),
  ('在 Lite 之外，考察主动性（信息推送与主动执行）、跨会话、事件驱动、长程任务和交接。', 'Beyond Lite, it tests proactivity (pushing information and acting on its own), cross-session work, event-driven tasks, long-horizon tasks and handoffs.'),
  ('23 个任务，19 个国内常用 app 的仿真版本。', '23 tasks, with simulated versions of 19 apps commonly used in China.'),
  ('题目更多，环境也更复杂。', 'More tasks and a more complex environment.')],
 'harness': [
  ('Harness 能力', 'Harness capabilities'),
  ('<h3>事件驱动</h3>', '<h3>Event-driven</h3>'), ('<h3>订阅</h3>', '<h3>Subscriptions</h3>'),
  ('<h3>多个出口</h3>', '<h3>Multiple outlets</h3>'), ('<h3>记忆</h3>', '<h3>Memory</h3>'),
  ('通知、消息和用户状态的变化都能把 Agent 叫醒，不用等用户开口。', 'Notifications, messages and changes in the user’s state can all wake the agent; it does not wait for the user to speak.'),
  ('Agent 自己决定订阅哪些事件，用程序或模型筛掉不用管的。', 'The agent decides which events to subscribe to, and filters out the rest with code or a model.'),
  ('Agent 对用户说话有三个口：消息、推送、信息流。', 'The agent has three ways to reach the user: message, push notification, feed.'),
  ('档案、在办的事和授权跨会话保留，每条授权带用户的原话和日期。', 'The profile, open tasks and authorizations persist across sessions; each authorization keeps the user’s exact words and the date.')],
 'team': [
  ('<h2 class="t">团队</h2>', '<h2 class="t">Team</h2>'),
  ('>模型侧<', '>Model side<'), ('>产品侧<', '>Product side<'),
  ('<g font-size="56" font-weight="600">', '<g font-size="48" font-weight="600">'),
  ('>Agent 团队<', '>Agent team<'), ('>产品经理<', '>Product managers<'), ('>评测<', '>Evals<'),
  ('>做后训练<', '>post-training<'), ('>模型<', '>Model<')],
 'factors': [
  ('关键要素和竞争', 'Key factors and competition'),
  ('<p>模型</p><p>生态</p><p>入口</p><p>Context</p><p>人才</p>', '<p>Model</p><p>Ecosystem</p><p>Entry point</p><p>Context</p><p>Talent</p>')],
 'howto': [
  ('怎么做？', 'How do we do it?'),
  ('产品基建', 'Product infrastructure'), ('<p class="tk">模型训练</p>', '<p class="tk">Model training</p>'), ('<p class="tk">生态</p>', '<p class="tk">Ecosystem</p>'),
  ('<p>数据回流</p>', '<p>Data flows back</p>'), ('<p>评测</p>', '<p>Evals</p>'),
  ('Benchmark 和 RL data', 'Benchmark and RL data'), ('<p>后训练</p>', '<p>Post-training</p>'),
  ('商家 Agent', 'Merchant agents'), ('商家 data API', 'Merchant data APIs'), ('<p>鉴权</p>', '<p>Auth</p>'), ('<p>支付</p>', '<p>Payments</p>')],
 'biz': [
  ('商业模式', 'Business model'), ('订阅制', 'Subscription'), ('高价值人群', 'High-value users'),
  ('<h3>佣金</h3>', '<h3>Commission</h3>'), ('Take rate，agent commerce', 'Take rate, agent commerce'),
  ('<h3>广告</h3>', '<h3>Advertising</h3>'),
  ('面向 agent 的搜索 / 推荐平台；搜索 / 推荐 as tool', 'Search and recommendation platforms built for agents; search and recommendation as tools')],
}
ABIL = [('找信息', 'Finding information'), ('用信息', 'Using information'), ('排方案', 'Planning'), ('懂用户', 'Understanding the user'),
        ('向用户交代', 'Reporting to the user'), ('分寸', 'Judgment about acting')]


def en(sid):
    s = zh(sid)
    for a, b in EN.get(sid, []):
        assert a in s, (sid, a)
        s = s.replace(a, b)
    if sid in ('metasplit', 'meta1', 'meta2'):
        for a, b in ABIL:
            s = s.replace(f'<p class="cmp-k">{a}</p>', f'<p class="cmp-k">{b}</p>')
    for a, b in EY:
        s = s.replace(a, b)
    if sid == 'score':
        img = base64.b64encode(open(CHART_EN, 'rb').read()).decode()
        s, n = re.subn(r'data:image/png;base64,[A-Za-z0-9+/=]+', 'data:image/png;base64,' + img, s)
        assert n == 1
    left = re.findall(r'[一-鿿]+', re.sub(r'data:[^"]+', '', s))
    assert not left, (sid, left)
    # the Chinese copy of each diagram is hidden with display:none, so ids must not collide
    s = re.sub(r'id="([\w-]+)"', r'id="\1-en"', s)
    s = re.sub(r'url\(#([\w-]+)\)', r'url(#\1-en)', s)
    s = s.replace(f'<section id="{sid}-en"', f'<section id="{sid}"')
    return s


css = open(SRC + '/deck.css', encoding='utf-8').read()
css = re.sub(r'(?s)^.*?\nsection \{', 'section {', css, count=1)          # drop :root and body blocks
css = re.sub(r'(?m)^section', '.deck section', css)
css = css.replace('.dark::before, .dark::after', '.deck section.dark::before, .deck section.dark::after')
css = re.sub(r'(?m)^@keyframes.*\n|^\.cover-(title|sub) \{ animation.*\n', '', css)

frames = lambda f: '\n'.join(f'<div class="frame">{f(s)}</div>' for s in ORDER)

page = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Personal Agent · Miu Lab</title>
<meta name="description" content="Personal Agent: a talk on Personal AGI, eval-driven product development, MiuLifeBench and the harness a personal agent needs.">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<meta property="og:title" content="Personal Agent · Miu Lab">
<meta property="og:description" content="Personal Agent: a talk on Personal AGI, eval-driven product development, MiuLifeBench and the harness a personal agent needs.">
<meta property="og:url" content="https://miulab.ai/how-to-build-personal-agent-20261203/">
<meta property="og:type" content="article">
<script>
(function(){{var d=document.documentElement;try{{var t=localStorage.getItem('theme');if(t)d.setAttribute('data-theme',t);
var l=localStorage.getItem('ui-lang')||((navigator.language||'').toLowerCase().indexOf('zh')===0?'zh':'en');d.setAttribute('data-ui',l);if(l==='zh')d.lang='zh';}}catch(e){{}}}})();
</script>
<script>
/* Size the slides before they are painted; the script at the end of the page corrects it exactly. */
(function(){{try{{var w=window.innerWidth||document.documentElement.clientWidth,p=w<=700?12:24,f=Math.min(1100,w-2*p)-2;
if(f>0)document.write('<style>html .deck .frame > section{{-webkit-transform:scale('+f/1920+');transform:scale('+f/1920+')}}</style>');}}catch(e){{}}}})();
</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;600&display=swap">
<style>
:root {{ --pbg: #fff; --pink: #111; --pline: #e8e8e8; color-scheme: light;
  --font: "Outfit", "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Microsoft YaHei", system-ui, sans-serif; }}
@media (prefers-color-scheme: dark) {{ :root:not([data-theme="light"]) {{ --pbg: #111; --pink: #eee; --pline: #262626; color-scheme: dark; }} }}
:root[data-theme="dark"] {{ --pbg: #111; --pink: #eee; --pline: #262626; color-scheme: dark; }}
body {{ margin: 0; background: var(--pbg); color: var(--pink); font: 400 16px/1.85 var(--font);
  padding: 10vh max(24px, env(safe-area-inset-right, 0px)) 12vh max(24px, env(safe-area-inset-left, 0px)); }}
main {{ max-width: 1100px; margin: 0 auto; }}
a {{ color: inherit; text-decoration: none; }}
header {{ display: flex; justify-content: space-between; align-items: center; margin: 0 0 48px; }}
header h1 {{ font-size: 16px; font-weight: 600; margin: 0; }}
header button {{ color: inherit; background: none; border: 0; padding: 2px; margin-left: 8px; cursor: pointer; opacity: .6; line-height: 0; }}
header button:hover {{ opacity: 1; }}
header svg {{ width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }}
.sun, :root[data-shown-theme="dark"] .moon {{ display: none; }}
:root[data-shown-theme="dark"] .sun {{ display: inline; }}
footer {{ margin-top: 64px; font-size: 14px; font-weight: 600; }}
.a-zh, :root[data-ui="zh"] .a-en {{ display: none; }}
:root[data-ui="zh"] .a-zh {{ display: block; }}

/* The slides keep their own light palette in both themes */
.deck {{ --bg: #ffffff; --ink: #111111; --soft: #f6f6f6; font-family: var(--font); color: var(--ink); }}
html {{ -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }}
.deck, .deck * {{ -webkit-text-size-adjust: 100%; text-size-adjust: 100%; max-height: 1000000px; }}
@media (max-width: 700px) {{ body {{ padding: 24px 12px 48px; }} header {{ margin-bottom: 24px; }} .frame {{ margin-bottom: 12px; }} }}
.frame {{ position: relative; width: 100%; height: 0; padding-top: 56.25%; overflow: hidden; border: 1px solid var(--pline); margin: 0 0 24px; background: #fff; }}
.deck .frame > section {{ position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; transform-origin: 0 0; -webkit-transform-origin: 0 0; transform: scale(.5); }}
{css}
/* English runs longer than Chinese: narrower type where the layout is tight */
.a-en .run .q::before {{ content: "Agent: "; }}
.a-en .bcase .hidden {{ font-size: 26px; margin-top: 20px; }}
.a-en .run .did, .a-en .run .q, .a-en .run .end {{ font-size: 23px; line-height: 1.45; margin-top: 8px; }}
.a-en .bcase .t {{ font-size: 54px; }}
.a-en .cmp-row {{ grid-template-columns: 400px 1fr 1fr; }}
.a-en .cmp-row.six {{ grid-template-columns: 500px 1fr 160px; }}
.a-en .cmp-k {{ font-size: 36px; }}
.a-en .cmp-v {{ font-size: 30px; }}
.a-en .cmp-row.six .cmp-v {{ font-size: 30px; }}
.a-en .t {{ font-size: 58px; }}
.a-en .big {{ font-size: 88px; }}
.a-en .side .big {{ font-size: 56px; }}
.a-en .cols.lg h3 {{ font-size: 60px; }}
.a-en .cols.lg .d {{ font-size: 38px; }}
.a-en .cols4 h3 {{ font-size: 44px; }}
.a-en .cols4 .d {{ font-size: 30px; }}
.a-en .chips p {{ font-size: 38px; }}
.a-en .nums .u {{ font-size: 34px; }}
.a-en .rows.tight .rv {{ font-size: 32px; }}
.a-en .track {{ grid-template-columns: 300px 1fr; }}
.a-en .track .tk {{ font-size: 34px; }}
.a-en .shots-side .d {{ font-size: 26px; }}
.a-en .chart-side .d {{ font-size: 30px; }}
.a-en #score .t, .a-en #metasplit .t, .a-en #meta1 .t {{ font-size: 44px; }}
.a-en #metasplit .cmp-row.six {{ grid-template-columns: 420px 1fr 140px; }}
.a-en #metasplit .cmp-k {{ font-size: 32px; }}
.a-en #metasplit .cmp-row.six .cmp-v {{ font-size: 25px; }}
.deck #miubridge .shots-side .d {{ font-size: 27px; }}
.deck #miubridge .shots-side .k {{ margin-top: 20px; padding-top: 12px; }}
.a-en #miubridge .shots-side .d {{ font-size: 24px; }}
.a-en #miubridge .shots-side .k {{ font-size: 26px; }}
</style>
</head>
<body>
<main>
  <header>
    <h1><a href="/">Miu Lab</a></h1>
    <span class="switches" hidden>
      <button type="button" id="lang-switch"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 8 6 6M4 14l6-6 2-3M2 5h12M7 2h1M22 22l-5-10-5 10M14 18h6"/></svg></button>
      <button type="button" id="theme-switch"><svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg><svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3 7 7M17 17l1.7 1.7M18.7 5.3 17 7M7 17l-1.7 1.7"/></svg></button>
    </span>
  </header>
<div class="deck a-zh" lang="zh">
{frames(zh)}
</div>
<div class="deck a-en" lang="en">
{frames(en)}
</div>
  <footer><a href="/">Miu Lab</a></footer>
</main>
<script>
(function () {{
  var d = document.documentElement;
  var langBtn = document.getElementById('lang-switch');
  var themeBtn = document.getElementById('theme-switch');
  function theme() {{ return d.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); }}
  function fit() {{
    var fs = document.querySelectorAll('.frame');
    for (var i = 0; i < fs.length; i++) {{ var w = fs[i].clientWidth, c = fs[i].firstElementChild; if (w && c) {{ c.style.webkitTransform = c.style.transform = 'scale(' + (w / 1920) + ')'; }} }}
  }}
  function label() {{
    var zh = d.getAttribute('data-ui') === 'zh', dark = theme() === 'dark';
    d.lang = zh ? 'zh' : 'en';
    d.setAttribute('data-shown-theme', dark ? 'dark' : 'light');
    var l = zh ? 'Switch to English' : '切换到中文';
    var t = dark ? (zh ? '切换到浅色' : 'Switch to light') : (zh ? '切换到深色' : 'Switch to dark');
    langBtn.title = l; langBtn.setAttribute('aria-label', l);
    themeBtn.title = t; themeBtn.setAttribute('aria-label', t);
    fit();
  }}
  function save(k, v) {{ try {{ localStorage.setItem(k, v); }} catch (e) {{}} }}
  langBtn.onclick = function () {{ var next = d.getAttribute('data-ui') === 'zh' ? 'en' : 'zh'; d.setAttribute('data-ui', next); save('ui-lang', next); label(); }};
  themeBtn.onclick = function () {{ var next = theme() === 'dark' ? 'light' : 'dark'; d.setAttribute('data-theme', next); save('theme', next); label(); }};
  label();
  addEventListener('resize', fit);
  addEventListener('orientationchange', fit);
  addEventListener('load', fit);
  addEventListener('pageshow', fit);
  try {{ matchMedia('(prefers-color-scheme: dark)').addEventListener('change', label); }} catch (e) {{}}
  document.querySelector('.switches').hidden = false;
}})();
</script>
</body>
</html>
'''
open(OUT, 'w', encoding='utf-8').write(page)
print(OUT, len(page), len(ORDER), 'slides per language')
