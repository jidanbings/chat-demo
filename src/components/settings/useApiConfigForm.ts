import { useState } from 'react'
import { ApiError, verifyApiKey } from '../../services/api/client.js'
import {
  DEFAULT_TRANSCRIBE_MODEL,
  normalizeApiBaseUrl,
  type ApiProtocol,
} from '../../services/api/endpoint.js'
import { classifyApiError } from '../../services/api/errors.js'
import { setApiConfig, useSettings } from '../../services/settings.js'
import { useTranslate, type TranslationKey } from '../../i18n/index.js'

/**
 * 访客自带 API 配置：地址、模型、协议和 Key 一起校验并保存。
 * 编辑已保存的配置时 Key 可以留空，表示沿用当前已保存的 Key。
 */
export const useApiConfigForm = (onSaved?: () => void) => {
  const t = useTranslate()
  const saved = useSettings.getState()
  const [protocol, setProtocolState] = useState<ApiProtocol>(saved.apiProtocol)
  const [baseUrl, setBaseUrlState] = useState(saved.apiBaseUrl)
  const [model, setModelState] = useState(saved.apiModel)
  const [transcribeModel, setTranscribeModelState] = useState(saved.apiTranscribeModel)
  const [key, setKeyState] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [failure, setFailure] = useState<{ cause: unknown } | null>(null)
  const [validationError, setValidationError] = useState<TranslationKey | null>(null)

  const cause = failure?.cause
  const error =
    validationError !== null
      ? t(validationError)
      : failure === null
        ? null
        : classifyApiError(cause) === 'unauthorized'
          ? t('apiKeyInvalid')
          : classifyApiError(cause) === 'network'
            ? t('commonNetworkErrorToast')
            : t('apiKeyVerificationFailed', {
                message:
                  cause instanceof ApiError && cause.localMessage
                    ? t(cause.localMessage.key, cause.localMessage.params)
                    : cause instanceof Error
                      ? cause.message
                      : String(cause),
              })

  const clearMessages = () => {
    setFailure(null)
    setValidationError(null)
  }

  const prepare = () => {
    const apiBaseUrl = normalizeApiBaseUrl(baseUrl, protocol)
    if (!apiBaseUrl) {
      setValidationError('apiConfigUrlInvalid')
      setFailure(null)
      return null
    }
    const apiModel = model.trim()
    if (!apiModel) {
      setValidationError('apiConfigModelRequired')
      setFailure(null)
      return null
    }
    const apiTranscribeModel = transcribeModel.trim() || DEFAULT_TRANSCRIBE_MODEL
    const apiKey = key.trim() || saved.apiKey
    if (!apiKey) {
      setValidationError('apiConfigKeyRequired')
      setFailure(null)
      return null
    }
    setValidationError(null)
    return { apiKey, apiBaseUrl, apiModel, apiTranscribeModel, apiProtocol: protocol }
  }

  const save = (config: NonNullable<ReturnType<typeof prepare>>) => {
    setApiConfig(config)
    setKeyState('')
    setFailure(null)
    setValidationError(null)
    onSaved?.()
  }

  const submit = async () => {
    if (verifying) {
      return
    }
    const config = prepare()
    if (!config) {
      return
    }
    setVerifying(true)
    setFailure(null)
    try {
      await verifyApiKey(config.apiKey, { apiBaseUrl: config.apiBaseUrl })
      save(config)
    } catch (e) {
      setFailure({ cause: e })
    } finally {
      setVerifying(false)
    }
  }

  /** 服务商没有实现 /models 时，允许访客跳过校验直接保存；实际对话错误仍会展示。 */
  const saveAnyway = () => {
    const config = prepare()
    if (config) {
      save(config)
    }
  }

  const update =
    <T>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value)
      clearMessages()
    }

  return {
    protocol,
    baseUrl,
    model,
    transcribeModel,
    key,
    setProtocol: update(setProtocolState),
    setBaseUrl: update(setBaseUrlState),
    setModel: update(setModelState),
    setTranscribeModel: update(setTranscribeModelState),
    setKey: update(setKeyState),
    verifying,
    error,
    canSaveAnyway: failure !== null,
    hasSavedKey: Boolean(saved.apiKey),
    submit,
    saveAnyway,
  }
}

export type ApiConfigForm = ReturnType<typeof useApiConfigForm>
