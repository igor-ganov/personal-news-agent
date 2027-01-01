-- FD-9: the owner's feed topics (request of 2027-01-01).
--
-- Adds the root topics the owner asked for to his document only (the one
-- holding the first topic seeded by 0005), each unless a root topic of that
-- title already exists. Nothing is edited or removed; every added topic bumps
-- the revision, so devices merge it on their next sync.
--
-- Generated: bun services/api/scripts/feed-topics.ts

UPDATE documents
SET body = json_set(body, '$.topics.topic_ca63a0ec-5646-4d52-be94-3539e3008558', json('{"id":"topic_ca63a0ec-5646-4d52-be94-3539e3008558","parentId":null,"title":"Политика","brief":"Что решают и меняют правительства: Европа, США, мир. Решения, выборы, законы и их последствия.","focusAreas":[{"id":"focus_c95ef58b-46b9-4b24-bad8-7997ab338642","title":"Евросоюз","detail":"Решения ЕС, Еврокомиссия и Европарламент, что меняется для живущих в Европе.","weight":3},{"id":"focus_636442d3-5a18-4814-b7b1-e92515c19baf","title":"США","detail":"Политика США и её последствия для Европы и мира.","weight":3},{"id":"focus_bd29d424-9df1-418e-9468-1c0af4fc5abd","title":"Международные отношения","detail":"Союзы, саммиты, санкции, переговоры.","weight":3}],"excludes":["светская хроника политиков","пересказ скандалов без последствий"],"language":"ru","level":"intermediate","createdAt":"2027-01-01T16:24:22.634Z","updatedAt":"2027-01-01T16:24:22.634Z","feed":"news"}')),
    revision = revision + 1,
    updated_at = '2027-01-01T16:24:22.634Z'
WHERE json_extract(body, '$.topics.topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = 'Политика' AND json_extract(value, '$.parentId') IS NULL
  );

UPDATE documents
SET body = json_set(body, '$.topics.topic_5286bc81-9bb5-48e9-96d7-fa83902f38d0', json('{"id":"topic_5286bc81-9bb5-48e9-96d7-fa83902f38d0","parentId":null,"title":"Экономика","brief":"Макроэкономика и то, что она значит для людей: цены, работа, зарплаты, энергия, рынки.","focusAreas":[{"id":"focus_c72ca49e-59e2-41cc-938f-c46ab37df967","title":"Инфляция и ставки","detail":"ЕЦБ, ФРС, цены и стоимость жизни.","weight":3},{"id":"focus_c771adf9-2588-49ff-b72e-ec0f53020e2d","title":"Рынок труда","detail":"Занятость, зарплаты, условия труда, автоматизация и ИИ.","weight":3},{"id":"focus_018f6a3d-2587-41b0-8312-765f0b5c7441","title":"Энергия и сырьё","detail":"Газ, нефть, электричество, их цены и политика.","weight":3}],"excludes":["советы по инвестициям","криптовалютный хайп"],"language":"ru","level":"intermediate","createdAt":"2027-01-01T16:24:22.634Z","updatedAt":"2027-01-01T16:24:22.634Z","feed":"news"}')),
    revision = revision + 1,
    updated_at = '2027-01-01T16:24:22.634Z'
WHERE json_extract(body, '$.topics.topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = 'Экономика' AND json_extract(value, '$.parentId') IS NULL
  );

UPDATE documents
SET body = json_set(body, '$.topics.topic_cfe475ab-888e-45b9-96ad-e93a48f556df', json('{"id":"topic_cfe475ab-888e-45b9-96ad-e93a48f556df","parentId":null,"title":"Рабочее движение","brief":"Профсоюзы, забастовки и борьба за права работников сегодня — и история рабочего движения, чтобы понимать, откуда всё пришло.","focusAreas":[{"id":"focus_f97386e2-4dc4-4167-ae14-7503e88ef116","title":"Забастовки и профсоюзы сейчас","detail":"Италия (CGIL, USB), Европа, США: требования, итоги, переговоры.","weight":3},{"id":"focus_7f7862b1-78a8-4841-87a7-c9c803eba8c9","title":"Трудовое право","detail":"Законы о труде, договоры, платформенная занятость.","weight":3},{"id":"focus_c0247dae-680e-43dd-b25c-e39c2ddfdf61","title":"История рабочего движения","detail":"От Интернационалов до итальянского «жаркой осени» и русских рабочих движений: события, идеи, люди.","weight":3}],"excludes":["партийная агитация без фактов"],"language":"ru","level":"intermediate","createdAt":"2027-01-01T16:24:22.634Z","updatedAt":"2027-01-01T16:24:22.634Z","feed":"both"}')),
    revision = revision + 1,
    updated_at = '2027-01-01T16:24:22.634Z'
WHERE json_extract(body, '$.topics.topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = 'Рабочее движение' AND json_extract(value, '$.parentId') IS NULL
  );

UPDATE documents
SET body = json_set(body, '$.topics.topic_4c0736d8-4b26-4577-8f4f-a7526abb56c5', json('{"id":"topic_4c0736d8-4b26-4577-8f4f-a7526abb56c5","parentId":null,"title":"Война в Украине","brief":"Что происходит на фронте, в переговорах и в тылу; факты с разных сторон и кто что утверждает.","focusAreas":[{"id":"focus_c611f6fb-87ea-44c4-a5b7-d6b130e3f83d","title":"Фронт","detail":"Изменения линии фронта, удары, потери — по проверяемым источникам.","weight":3},{"id":"focus_7a5ba193-5cca-443a-9c3c-1da2d9f9f5a1","title":"Переговоры и дипломатия","detail":"Мирные инициативы, позиции сторон, гарантии безопасности.","weight":3},{"id":"focus_e84821ee-f53d-4d0e-924d-490fdddf9864","title":"Санкции и помощь","detail":"Санкции против России, военная и финансовая помощь Украине.","weight":3},{"id":"focus_aacca880-8160-4e72-a908-1b6e1a587f58","title":"Люди","detail":"Беженцы, мобилизация, гуманитарная ситуация.","weight":3}],"excludes":["пропаганда без источников","слухи из анонимных телеграм-каналов"],"language":"ru","level":"intermediate","createdAt":"2027-01-01T16:24:22.634Z","updatedAt":"2027-01-01T16:24:22.634Z","feed":"news"}')),
    revision = revision + 1,
    updated_at = '2027-01-01T16:24:22.634Z'
WHERE json_extract(body, '$.topics.topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = 'Война в Украине' AND json_extract(value, '$.parentId') IS NULL
  );

UPDATE documents
SET body = json_set(body, '$.topics.topic_b4cb0577-a83f-467c-ae51-507f71af724d', json('{"id":"topic_b4cb0577-a83f-467c-ae51-507f71af724d","parentId":null,"title":"Кризисы и другие войны","brief":"Вооружённые конфликты и кризисы в мире помимо Украины: что происходит, почему, чем грозит.","focusAreas":[{"id":"focus_d8e49262-add3-43ae-9e3e-c9e74530c87d","title":"Ближний Восток","detail":"Израиль и Газа, Ливан, Иран, Сирия, Йемен.","weight":3},{"id":"focus_e761459c-25ff-4c84-9778-3ca63f963ced","title":"Африка","detail":"Судан, Сахель, Конго и другие конфликты.","weight":3},{"id":"focus_00c0c070-dd28-4eb2-a380-4b7a7af8404f","title":"Азия","detail":"Тайвань, Корея, Мьянма, Индия и Пакистан.","weight":3},{"id":"focus_b84c2e89-46ca-4e49-bda5-97385bcfded2","title":"Гуманитарные кризисы","detail":"Голод, беженцы, катастрофы.","weight":3}],"excludes":["конспирология"],"language":"ru","level":"intermediate","createdAt":"2027-01-01T16:24:22.634Z","updatedAt":"2027-01-01T16:24:22.634Z","feed":"news"}')),
    revision = revision + 1,
    updated_at = '2027-01-01T16:24:22.634Z'
WHERE json_extract(body, '$.topics.topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = 'Кризисы и другие войны' AND json_extract(value, '$.parentId') IS NULL
  );

UPDATE documents
SET body = json_set(body, '$.topics.topic_3864b541-8ead-4ac9-aac3-e32a4f7ebc90', json('{"id":"topic_3864b541-8ead-4ac9-aac3-e32a4f7ebc90","parentId":null,"title":"Россия","brief":"Что происходит в России: власть, репрессии, экономика, общество, жизнь людей.","focusAreas":[{"id":"focus_afbca2df-f5fc-4566-b3eb-0b1fa5f020a1","title":"Власть и репрессии","detail":"Законы, приговоры, политзаключённые, цензура.","weight":3},{"id":"focus_7fa80525-4bc4-4c59-a68f-67a7f09517f6","title":"Экономика","detail":"Санкции, бюджет, цены, рынок труда.","weight":3},{"id":"focus_b91a60af-0f6f-4ffe-9008-aadef0afb3a4","title":"Общество","detail":"Жизнь людей, протесты, эмиграция, культура.","weight":3}],"excludes":["государственная пропаганда без проверки"],"language":"ru","level":"intermediate","createdAt":"2027-01-01T16:24:22.634Z","updatedAt":"2027-01-01T16:24:22.634Z","feed":"news"}')),
    revision = revision + 1,
    updated_at = '2027-01-01T16:24:22.634Z'
WHERE json_extract(body, '$.topics.topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = 'Россия' AND json_extract(value, '$.parentId') IS NULL
  );

UPDATE documents
SET body = json_set(body, '$.topics.topic_e7d164c6-ddc1-4d66-a838-db55e79ad959', json('{"id":"topic_e7d164c6-ddc1-4d66-a838-db55e79ad959","parentId":null,"title":"Италия","brief":"Политика, законы, экономика и общество Италии — то, что касается живущего в стране.","focusAreas":[{"id":"focus_e4669c09-dda6-4ede-9a32-01d443f8be6f","title":"Правительство и законы","detail":"Решения правительства и парламента, реформы.","weight":3},{"id":"focus_ba2515e0-5cfe-4c17-a52c-fa5c213b5b0b","title":"Налоги и бюрократия","detail":"Изменения в налогах, INPS, документы, права резидентов.","weight":3},{"id":"focus_46b2c002-8993-4190-9f90-5c1ab82bf0d6","title":"Общество","detail":"Забастовки, транспорт, здравоохранение, события по стране.","weight":3}],"excludes":["футбол","светская хроника"],"language":"ru","level":"intermediate","createdAt":"2027-01-01T16:24:22.634Z","updatedAt":"2027-01-01T16:24:22.634Z","feed":"news"}')),
    revision = revision + 1,
    updated_at = '2027-01-01T16:24:22.634Z'
WHERE json_extract(body, '$.topics.topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = 'Италия' AND json_extract(value, '$.parentId') IS NULL
  );

UPDATE documents
SET body = json_set(body, '$.topics.topic_344d4b57-12fe-4231-9314-1db3290c3826', json('{"id":"topic_344d4b57-12fe-4231-9314-1db3290c3826","parentId":null,"title":"Генуя","brief":"Новости Генуи и Лигурии: город, транспорт, стройки, порт, администрация, события.","focusAreas":[{"id":"focus_d32526b8-8f98-41ae-aef0-0a56f481a16f","title":"Городская жизнь","detail":"Решения мэрии, районы, безопасность, услуги.","weight":3},{"id":"focus_cdc38905-fd12-4e21-9995-560f00b0dd35","title":"Транспорт и стройки","detail":"AMT, поезда, автострады, Gronda, туннели, перекрытия.","weight":3},{"id":"focus_8e4b9821-b32f-480b-8513-b78c62847c63","title":"Порт и работа","detail":"Порт Генуи, предприятия, забастовки, рабочие места.","weight":3},{"id":"focus_0124c815-3419-4f5b-9349-c558335c6f8d","title":"События","detail":"Выставки, фестивали, что посмотреть в городе.","weight":3}],"excludes":["футбол"],"language":"ru","level":"intermediate","createdAt":"2027-01-01T16:24:22.634Z","updatedAt":"2027-01-01T16:24:22.634Z","feed":"news"}')),
    revision = revision + 1,
    updated_at = '2027-01-01T16:24:22.634Z'
WHERE json_extract(body, '$.topics.topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = 'Генуя' AND json_extract(value, '$.parentId') IS NULL
  );

UPDATE documents
SET body = json_set(body, '$.topics.topic_6269d03b-91af-4e41-a94d-b4b959454b1d', json('{"id":"topic_6269d03b-91af-4e41-a94d-b4b959454b1d","parentId":null,"title":"Программная инженерия","brief":"Рост как инженера: проектирование систем, качество кода, тестирование, надёжность, работа с legacy.","focusAreas":[{"id":"focus_20689084-416d-4b03-9b6b-5f52391fbf86","title":"Проектирование систем","detail":"Распределённые системы, данные, согласованность, масштабирование.","weight":3},{"id":"focus_04c73d64-7ff5-4d59-891c-f7f0d557fbd3","title":"Качество и тесты","detail":"Тестирование, рефакторинг, ревью, поддерживаемость.","weight":3},{"id":"focus_7680d732-26ec-4cfc-bef0-fdf9a993ba5c","title":"Надёжность","detail":"Наблюдаемость, инциденты, SRE-практики.","weight":3}],"excludes":["вводные статьи для новичков","списки «10 советов»"],"language":"ru","level":"advanced","createdAt":"2027-01-01T16:24:22.634Z","updatedAt":"2027-01-01T16:24:22.634Z","feed":"learning"}')),
    revision = revision + 1,
    updated_at = '2027-01-01T16:24:22.634Z'
WHERE json_extract(body, '$.topics.topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = 'Программная инженерия' AND json_extract(value, '$.parentId') IS NULL
  );

UPDATE documents
SET body = json_set(body, '$.topics.topic_cdd15ae5-df69-4fd3-840b-185d28f8ae38', json('{"id":"topic_cdd15ae5-df69-4fd3-840b-185d28f8ae38","parentId":null,"title":"Кибербезопасность","brief":"Безопасность приложений и инфраструктуры: атаки, защита, безопасная разработка — глубже, чем вход и ключи.","focusAreas":[{"id":"focus_ca895351-5470-49e1-bbe4-56bff27cd165","title":"Безопасность приложений","detail":"OWASP, уязвимости веба и API, безопасный код.","weight":3},{"id":"focus_e99807eb-3531-48d2-9038-8a706bd77af9","title":"Цепочка поставок","detail":"Зависимости, CI, подписи, SBOM.","weight":3},{"id":"focus_2bc7fff5-3eef-4cf2-922f-b6abbeb26632","title":"Инфраструктура и облако","detail":"Сети, Kubernetes, IAM, обнаружение атак.","weight":3},{"id":"focus_d7819d20-f2ea-44ca-8f39-bb86166205ea","title":"Разбор инцидентов","detail":"Как ломали реальные системы и что из этого следует.","weight":3}],"excludes":["реклама продуктов безопасности"],"language":"ru","level":"intermediate","createdAt":"2027-01-01T16:24:22.634Z","updatedAt":"2027-01-01T16:24:22.634Z","feed":"learning"}')),
    revision = revision + 1,
    updated_at = '2027-01-01T16:24:22.634Z'
WHERE json_extract(body, '$.topics.topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = 'Кибербезопасность' AND json_extract(value, '$.parentId') IS NULL
  );

UPDATE documents
SET body = json_set(body, '$.topics.topic_bb378800-07cb-48d6-b1a6-6d08936483ac', json('{"id":"topic_bb378800-07cb-48d6-b1a6-6d08936483ac","parentId":null,"title":"Бизнес","brief":"Как устроен и растёт бизнес: продукт, стратегия, финансы, продажи — для своих проектов и карьеры.","focusAreas":[{"id":"focus_f367912a-c586-43a9-b939-cf9f7410d121","title":"Продукт и стратегия","detail":"Позиционирование, поиск рынка, ценообразование.","weight":3},{"id":"focus_440e4555-26bc-42cb-b45f-2732396ceefe","title":"Финансы","detail":"Юнит-экономика, бюджеты, налоги для малого бизнеса.","weight":3},{"id":"focus_9517f856-86d4-4016-8178-d3a0eeb3db65","title":"Своё дело","detail":"Запуск проекта, первые клиенты, рост.","weight":3}],"excludes":["мотивационные истории успеха","инфобизнес"],"language":"ru","level":"beginner","createdAt":"2027-01-01T16:24:22.634Z","updatedAt":"2027-01-01T16:24:22.634Z","feed":"learning"}')),
    revision = revision + 1,
    updated_at = '2027-01-01T16:24:22.634Z'
WHERE json_extract(body, '$.topics.topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = 'Бизнес' AND json_extract(value, '$.parentId') IS NULL
  );

UPDATE documents
SET body = json_set(body, '$.topics.topic_44ba8b74-3193-411c-8cae-b9cf6c0b208b', json('{"id":"topic_44ba8b74-3193-411c-8cae-b9cf6c0b208b","parentId":null,"title":"Менеджмент","brief":"Управление командами и работой: лидерство, процессы, найм, развитие людей, техническое руководство.","focusAreas":[{"id":"focus_2ba50135-d4b9-45ca-b190-a0cc0e9c0481","title":"Лидерство","detail":"Решения, ответственность, обратная связь, доверие.","weight":3},{"id":"focus_3f482844-3464-430c-b0be-1a3a0786a5aa","title":"Команда и процессы","detail":"Планирование, приоритеты, встречи, удалённая работа.","weight":3},{"id":"focus_c42aee12-1de6-4383-bd4b-2a901d5c898b","title":"Техническое руководство","detail":"Staff/tech lead, архитектурные решения, влияние без власти.","weight":3}],"excludes":["корпоративные лозунги"],"language":"ru","level":"intermediate","createdAt":"2027-01-01T16:24:22.634Z","updatedAt":"2027-01-01T16:24:22.634Z","feed":"learning"}')),
    revision = revision + 1,
    updated_at = '2027-01-01T16:24:22.634Z'
WHERE json_extract(body, '$.topics.topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = 'Менеджмент' AND json_extract(value, '$.parentId') IS NULL
  );

UPDATE documents
SET body = json_set(body, '$.topics.topic_3b94cb60-0cb1-4cf4-982d-5b7a43523456', json('{"id":"topic_3b94cb60-0cb1-4cf4-982d-5b7a43523456","parentId":null,"title":"Психология","brief":"Психология для жизни и работы: мышление, эмоции, отношения, мотивация, стресс — на научной основе.","focusAreas":[{"id":"focus_7dc30ac3-737b-4745-aa57-9a26e109a7a4","title":"Мышление и решения","detail":"Когнитивные искажения, принятие решений.","weight":3},{"id":"focus_4f2ed328-9db0-432a-8c12-f8eb4879fb9a","title":"Эмоции и стресс","detail":"Регуляция эмоций, выгорание, устойчивость.","weight":3},{"id":"focus_f95479c2-9ddc-46eb-ab14-8036061c4b7f","title":"Отношения и общение","detail":"Конфликты, переговоры, привязанность.","weight":3},{"id":"focus_b38df98f-3bf4-4a25-823e-e02f4e0d58d7","title":"Мотивация и привычки","detail":"Как меняется поведение, фокус, прокрастинация.","weight":3}],"excludes":["эзотерика","поп-психология без исследований"],"language":"ru","level":"beginner","createdAt":"2027-01-01T16:24:22.634Z","updatedAt":"2027-01-01T16:24:22.634Z","feed":"learning"}')),
    revision = revision + 1,
    updated_at = '2027-01-01T16:24:22.634Z'
WHERE json_extract(body, '$.topics.topic_6c0ed593-1df9-4c3f-87af-6e0fe74b44c2') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM json_each(json_extract(documents.body, '$.topics'))
    WHERE json_extract(value, '$.title') = 'Психология' AND json_extract(value, '$.parentId') IS NULL
  );
