# Błędy

1. **Klasa slajdu `back` zderzyła się z przyciskiem `.back`** (audyt B1): cofanie pokazywało 48-pikselowe kółko zamiast slajdu. Przyczyna: krótka, ogólna nazwa klasy użyta w dwóch znaczeniach. Reguła: klasy stanu animacji nazywaj tak, żeby nie powtarzały nazw komponentów (`rev`, `entering`), i sprawdzaj rozmiar elementu w trakcie przejścia.
2. **Test gestów przesuwał myszą** (audyt B2): na dotyku przeglądarka przejmowała gest (`pointercancel`), test tego nie widział. Reguła: gesty testuj zdarzeniami dotyku (CDP `Input.dispatchTouchEvent`, `is_mobile`, `has_touch`), a powierzchnia gestów ma `touch-action: none`.
3. **Nieudane pobranie zostawało w pamięci podręcznej** (audyt B3). Reguła: cache obietnic usuwa wpis przy błędzie; każdy `fetch` ma komunikat i „Spróbuj ponownie” na ekranie, na którym jest użytkownik.
