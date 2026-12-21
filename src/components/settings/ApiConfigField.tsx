import { useState } from 'react'
import { Button } from '../base/Button.js'
import { IconButton } from '../base/IconButton.js'
import { IconEditOutline16 } from '../base/icons.js'
import type { ApiProtocol } from '../../services/api/endpoint.js'
import { useSettings } from '../../services/settings.js'
import { useTranslate } from '../../i18n/index.js'
import { useApiConfigForm, type ApiConfigForm } from './useApiConfigForm.js'
import styles from './Settings.module.css'

/** API 配置的编辑状态：输入框与摘要共用；修改已保存的 Key 时可以留空沿用原值。 */
export const useApiConfigEditor = () => {
  const apiKey = useSettings((state) => state.apiKey)
  const apiBaseUrl = useSettings((state) => state.apiBaseUrl)
  const apiModel = useSettings((state) => state.apiModel)
  const apiTranscribeModel = useSettings((state) => state.apiTranscribeModel)
  const apiProtocol = useSettings((state) => state.apiProtocol)
  const [editing, setEditing] = useState(false)
  const form = useApiConfigForm(() => setEditing(false))
  return {
    apiKey,
    apiBaseUrl,
    apiModel,
    apiTranscribeModel,
    apiProtocol,
    editing,
    setEditing,
    form,
    showForm: !apiKey || editing,
  }
}

export type ApiConfigEditor = ReturnType<typeof useApiConfigEditor>

const protocolLabel = (t: ReturnType<typeof useTranslate>, protocol: ApiProtocol) =>
  protocol === 'openai' ? t('apiConfigProtocolOpenAI') : t('apiConfigProtocolDeepSeek')

/** 访客自带的 API 地址、协议、模型和 Key：保存后显示摘要，点编辑才展开表单。 */
export const ApiConfigField = ({ editor }: { editor: ApiConfigEditor }) => {
  const t = useTranslate()
  const {
    apiKey,
    apiBaseUrl,
    apiModel,
    apiTranscribeModel,
    apiProtocol,
    editing,
    setEditing,
    form,
    showForm,
  } = editor

  return (
    <div className={styles.cell}>
      <div className={styles.apiConfig}>
        <div className={styles.apiConfigHeader}>
          <div className={styles.label}>{t('apiConfigTitle')}</div>
          {apiKey && !editing ? (
            <IconButton
              tone="primary"
              icon={<IconEditOutline16 />}
              tooltip={t('apiConfigEdit')}
              onClick={() => setEditing(true)}
            />
          ) : null}
        </div>
        {showForm ? (
          <ApiConfigFormFields form={form} />
        ) : (
          <div className={styles.apiConfigSummary}>
            <div className={styles.apiConfigSummaryRow}>
              <span className={styles.apiConfigSummaryLabel}>{t('apiConfigBaseUrl')}</span>
              <span className={styles.apiConfigSummaryValue} title={apiBaseUrl}>
                {apiBaseUrl}
              </span>
            </div>
            <div className={styles.apiConfigSummaryRow}>
              <span className={styles.apiConfigSummaryLabel}>{t('apiConfigProtocol')}</span>
              <span className={styles.apiConfigSummaryValue}>{protocolLabel(t, apiProtocol)}</span>
            </div>
            <div className={styles.apiConfigSummaryRow}>
              <span className={styles.apiConfigSummaryLabel}>{t('apiConfigModel')}</span>
              <span className={styles.apiConfigSummaryValue} title={apiModel}>
                {apiModel}
              </span>
            </div>
            {apiProtocol === 'openai' ? (
              <div className={styles.apiConfigSummaryRow}>
                <span className={styles.apiConfigSummaryLabel}>
                  {t('apiConfigTranscribeModel')}
                </span>
                <span className={styles.apiConfigSummaryValue} title={apiTranscribeModel}>
                  {apiTranscribeModel}
                </span>
              </div>
            ) : null}
            <div className={styles.apiConfigSummaryRow}>
              <span className={styles.apiConfigSummaryLabel}>{t('apiConfigKey')}</span>
              <span className={styles.apiConfigMask}>{'*'.repeat(apiKey?.length ?? 0)}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

const ApiConfigFormFields = ({ form }: { form: ApiConfigForm }) => {
  const t = useTranslate()
  return (
    <form
      className={styles.apiConfigForm}
      onSubmit={(event) => {
        event.preventDefault()
        void form.submit()
      }}
    >
      <div className={styles.apiConfigRow}>
        <label className={styles.label} htmlFor="api-base-url">
          {t('apiConfigBaseUrl')}
        </label>
        <div className={styles.apiConfigInput}>
          <input
            id="api-base-url"
            type="url"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder={t('apiConfigBaseUrlPlaceholder')}
            value={form.baseUrl}
            onChange={(event) => form.setBaseUrl(event.target.value)}
          />
        </div>
      </div>
      <div className={styles.apiConfigInline}>
        <div className={styles.apiConfigRow}>
          <label className={styles.label} htmlFor="api-protocol">
            {t('apiConfigProtocol')}
          </label>
          <div className={styles.apiConfigInput}>
            <select
              id="api-protocol"
              className={styles.apiConfigSelect}
              value={form.protocol}
              onChange={(event) => form.setProtocol(event.target.value as ApiProtocol)}
            >
              <option value="deepseek">{t('apiConfigProtocolDeepSeek')}</option>
              <option value="openai">{t('apiConfigProtocolOpenAI')}</option>
            </select>
          </div>
        </div>
        <div className={styles.apiConfigRow}>
          <label className={styles.label} htmlFor="api-model">
            {t('apiConfigModel')}
          </label>
          <div className={styles.apiConfigInput}>
            <input
              id="api-model"
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder={t('apiConfigModelPlaceholder')}
              value={form.model}
              onChange={(event) => form.setModel(event.target.value)}
            />
          </div>
        </div>
      </div>
      {form.protocol === 'openai' ? (
        <div className={styles.apiConfigRow}>
          <label className={styles.label} htmlFor="api-transcribe-model">
            {t('apiConfigTranscribeModel')}
          </label>
          <div className={styles.apiConfigInput}>
            <input
              id="api-transcribe-model"
              type="text"
              autoComplete="off"
              spellCheck={false}
              placeholder={t('apiConfigTranscribeModelPlaceholder')}
              value={form.transcribeModel}
              onChange={(event) => form.setTranscribeModel(event.target.value)}
            />
          </div>
        </div>
      ) : null}
      <div className={styles.apiConfigRow}>
        <label className={styles.label} htmlFor="api-key">
          {t('apiConfigKey')}
        </label>
        <div className={styles.apiConfigInput}>
          <input
            id="api-key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={
              form.hasSavedKey ? t('apiConfigKeyKeepPlaceholder') : t('apiConfigKeyPlaceholder')
            }
            value={form.key}
            onChange={(event) => form.setKey(event.target.value)}
          />
        </div>
      </div>
      <div className={styles.apiConfigHints}>
        <div className={styles.description}>{t('apiConfigHint')}</div>
        <div className={styles.description}>{t('apiConfigCompatibility')}</div>
        <div className={styles.description}>{t('apiConfigCorsHint')}</div>
      </div>
      {form.error ? (
        <div className={styles.error} role="alert">
          {form.error}
        </div>
      ) : null}
      <div className={styles.apiConfigActions}>
        <Button type="submit" variant="primary" size="m" disabled={form.verifying}>
          {form.verifying ? t('apiKeyVerifying') : t('apiConfigSave')}
        </Button>
        {form.canSaveAnyway ? (
          <>
            <Button
              type="button"
              variant="outlined"
              size="m"
              disabled={form.verifying}
              onClick={form.saveAnyway}
            >
              {t('apiConfigSaveAnyway')}
            </Button>
            <span className={styles.description}>{t('apiConfigSaveAnywayHint')}</span>
          </>
        ) : null}
      </div>
    </form>
  )
}
